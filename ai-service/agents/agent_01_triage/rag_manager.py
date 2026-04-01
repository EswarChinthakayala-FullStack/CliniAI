"""
╔══════════════════════════════════════════════════════════════════╗
║  ClinicAI — Medical RAG Manager                                  ║
║                                                                  ║
║  Production-grade retrieval-augmented generation pipeline        ║
║  for clinical guidelines with:                                   ║
║   • ChromaDB persistent vector store (all-MiniLM-L6-v2)          ║
║   • Multi-field metadata schema (guideline_id, source,           ║
║     category, urgency_tier, icd10_codes, evidence_level)         ║
║   • Category + urgency-aware filtered retrieval                  ║
║   • Relevance scoring with distance-to-confidence mapping        ║
║   • Incremental ingestion (only new/changed documents upserted)  ║
║   • Document hash-based change detection (no redundant re-ingest)║
║   • Graceful non-RAG fallback with keyword baseline retrieval    ║
║   • Health-check endpoint for Agent 05 / Agent 01 consumers      ║
║   • Thread-safe singleton pattern                                ║
╚══════════════════════════════════════════════════════════════════╝
"""

from __future__ import annotations

import hashlib
import logging
import os
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from threading import Lock
from typing import Any, Dict, List, Optional, Tuple

try:
    import chromadb
    from chromadb.utils import embedding_functions
    CHROMA_AVAILABLE = True
except ImportError:
    CHROMA_AVAILABLE = False

# ── Local KB import ───────────────────────────────────────────────────────────
sys.path.append(os.path.join(os.path.dirname(__file__), "data"))
try:
    from medical_kb import GUIDELINE_RAG
except ImportError:
    GUIDELINE_RAG: Dict[str, Any] = {}

logger = logging.getLogger("rag.medical_rag_manager")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)


# ═══════════════════════════════════════════════════════════════════════════════
#  CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

COLLECTION_NAME    = "medical_guidelines_v5"
EMBEDDING_MODEL    = "all-MiniLM-L6-v2"
DEFAULT_N_RESULTS  = 4
MAX_N_RESULTS      = 10

# Cosine distance → relevance confidence mapping
# ChromaDB L2 or cosine distances: lower = more similar
DISTANCE_CONFIDENCE_MAP: List[Tuple[float, float, str]] = [
    (0.20, 1.00, "Very High"),
    (0.40, 0.85, "High"),
    (0.60, 0.65, "Moderate"),
    (0.80, 0.45, "Low"),
    (1.00, 0.25, "Very Low"),
]

# Guideline categories used for filtered retrieval
VALID_CATEGORIES = {
    "triage", "cardiac", "respiratory", "neurological", "sepsis",
    "diabetes", "renal", "haematology", "gastroenterology", "oncology",
    "paediatrics", "obstetrics", "psychiatry", "pharmacology",
    "infection", "emergency", "palliative", "general",
}

# Urgency tiers (maps to ESI levels)
VALID_URGENCY_TIERS = {"emergency", "urgent", "semi-urgent", "routine", "self-care", "all"}

# Evidence levels (Oxford CEBM)
VALID_EVIDENCE_LEVELS = {"1a", "1b", "2a", "2b", "3", "4", "5", "expert_opinion", "unknown"}


# ═══════════════════════════════════════════════════════════════════════════════
#  DATA STRUCTURES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class GuidelineDocument:
    """
    Structured representation of a single medical guideline document.
    Maps to a ChromaDB document + metadata row.
    """
    guideline_id    : str
    content         : str
    source          : str = "Unknown"           # e.g. NICE | WHO | ESC | AHA | BTS
    category        : str = "general"           # one of VALID_CATEGORIES
    urgency_tier    : str = "routine"           # one of VALID_URGENCY_TIERS
    icd10_codes     : List[str] = field(default_factory=list)
    evidence_level  : str = "unknown"           # Oxford CEBM level
    publication_year: int = 0
    version         : str = "1.0"
    content_hash    : str = field(init=False)

    def __post_init__(self) -> None:
        self.content_hash = hashlib.sha1(self.content.encode()).hexdigest()[:16]
        # Normalise
        self.category     = self.category.lower().strip()
        self.urgency_tier = self.urgency_tier.lower().strip()

    def to_chromadb_metadata(self) -> Dict[str, Any]:
        return {
            "guideline_id"    : self.guideline_id,
            "source"          : self.source,
            "category"        : self.category,
            "urgency_tier"    : self.urgency_tier,
            "icd10_codes"     : ",".join(self.icd10_codes),
            "evidence_level"  : self.evidence_level,
            "publication_year": self.publication_year,
            "version"         : self.version,
            "content_hash"    : self.content_hash,
            "ingested_at"     : datetime.now(timezone.utc).isoformat(),
        }


@dataclass
class RetrievedGuideline:
    """Single retrieved guideline with relevance metadata."""
    guideline_id    : str
    content         : str
    source          : str
    category        : str
    urgency_tier    : str
    evidence_level  : str
    icd10_codes     : List[str]
    distance        : float
    confidence      : float
    confidence_label: str
    rank            : int


@dataclass
class RAGResult:
    """Full RAG retrieval result returned to consumers (Agent 01, 05)."""
    query               : str
    retrieved_guidelines: List[RetrievedGuideline]
    context_text        : str           # formatted string for LLM prompt injection
    total_retrieved     : int
    retrieval_mode      : str           # "vector" | "keyword_fallback" | "empty"
    latency_ms          : int
    filters_applied     : Dict[str, str]
    timestamp           : str


# ═══════════════════════════════════════════════════════════════════════════════
#  KEYWORD FALLBACK RETRIEVER  (zero-dependency baseline)
# ═══════════════════════════════════════════════════════════════════════════════

class KeywordFallbackRetriever:
    """
    Used when ChromaDB is unavailable.
    Simple TF-style keyword overlap score.
    In production: replace with BM25 (rank_bm25 library).
    """

    def __init__(self, guidelines: Dict[str, Any]) -> None:
        self._guidelines = guidelines

    def retrieve(self, query: str, n: int = DEFAULT_N_RESULTS) -> List[Tuple[str, str, float]]:
        query_tokens = set(query.lower().split())
        scored: List[Tuple[str, str, float]] = []

        for gid, content in self._guidelines.items():
            if not isinstance(content, str):
                content = content.get("content", str(content))
            doc_tokens   = set(content.lower().split())
            overlap      = len(query_tokens & doc_tokens)
            union        = len(query_tokens | doc_tokens)
            jaccard      = overlap / union if union > 0 else 0.0
            scored.append((gid, content, jaccard))

        scored.sort(key=lambda x: x[2], reverse=True)
        return scored[:n]


# ═══════════════════════════════════════════════════════════════════════════════
#  INGESTION ENGINE
# ═══════════════════════════════════════════════════════════════════════════════

class IngestionEngine:
    """
    Handles incremental, hash-based ingestion into ChromaDB.
    Only upserts documents whose content has changed since last ingest.
    """

    def __init__(self, collection: chromadb.Collection) -> None:
        self._collection = collection
        self._known_hashes: Dict[str, str] = {}   # guideline_id → content_hash
        self._refresh_hash_index()

    def _refresh_hash_index(self) -> None:
        """Build hash index from existing collection metadata."""
        try:
            existing = self._collection.get(include=["metadatas"])
            for i, meta in enumerate(existing.get("metadatas") or []):
                gid  = meta.get("guideline_id", existing["ids"][i])
                chash= meta.get("content_hash", "")
                self._known_hashes[gid] = chash
        except Exception as exc:
            logger.warning("Hash index build failed: %s", exc)

    def ingest(self, documents: List[GuidelineDocument]) -> Dict[str, int]:
        """
        Incrementally upserts only new or changed documents.
        Returns counts: {inserted, updated, skipped, failed}.
        """
        stats = {"inserted": 0, "updated": 0, "skipped": 0, "failed": 0}
        batch_size = 50

        to_upsert: List[GuidelineDocument] = []
        for doc in documents:
            known_hash = self._known_hashes.get(doc.guideline_id)
            if known_hash == doc.content_hash:
                stats["skipped"] += 1
                continue
            to_upsert.append(doc)
            if known_hash:
                stats["updated"] += 1
            else:
                stats["inserted"] += 1

        # Batch upsert
        for i in range(0, len(to_upsert), batch_size):
            batch = to_upsert[i : i + batch_size]
            try:
                self._collection.upsert(
                    ids       = [d.guideline_id for d in batch],
                    documents = [d.content for d in batch],
                    metadatas = [d.to_chromadb_metadata() for d in batch],
                )
                for d in batch:
                    self._known_hashes[d.guideline_id] = d.content_hash
            except Exception as exc:
                logger.error("Batch upsert failed (batch %d): %s", i // batch_size, exc)
                stats["failed"] += len(batch)
                stats["inserted"] -= sum(1 for d in batch if d.guideline_id not in self._known_hashes)
                stats["updated"]  -= sum(1 for d in batch if d.guideline_id in self._known_hashes)

        return stats

    @property
    def document_count(self) -> int:
        return len(self._known_hashes)


# ═══════════════════════════════════════════════════════════════════════════════
#  MEDICAL RAG MANAGER  — main class
# ═══════════════════════════════════════════════════════════════════════════════

class MedicalRAGManager:
    """
    Production-grade RAG pipeline for clinical guidelines.

    Consumed by:
      Agent 01 (Triage)          — retrieve urgency-tier + symptom guidelines
      Agent 05 (Decision Support)— retrieve differential diagnosis guidelines
      Agent 04 (Risk)            — retrieve intervention evidence

    Public API:
      retrieve_context(query, ...)             → str  (backward-compatible)
      retrieve(query, ...)                     → RAGResult
      add_guidelines(documents)               → Dict[str, int]
      delete_guideline(guideline_id)           → bool
      get_all_categories()                     → List[str]
      get_stats()                              → Dict
      health_check()                           → Dict
    """

    VERSION  = "2.0.0"
    _instance: Optional["MedicalRAGManager"] = None
    _lock    : Lock = Lock()

    def __new__(cls, db_path: Optional[str] = None) -> "MedicalRAGManager":
        """Thread-safe singleton pattern."""
        with cls._lock:
            if cls._instance is None:
                instance = super().__new__(cls)
                instance._initialised = False
                cls._instance = instance
        return cls._instance

    def __init__(self, db_path: Optional[str] = None) -> None:
        if self._initialised:
            return
        with self._lock:
            if self._initialised:
                return
            self._initialised = True
            self._db_path = db_path or os.path.join(
                os.path.dirname(__file__), "medical_vdb_v5"
            )
            self._vector_available = False
            self._collection: Optional[chromadb.Collection] = None
            self._ingestion: Optional[IngestionEngine] = None
            self._fallback = KeywordFallbackRetriever(GUIDELINE_RAG)
            self._ingest_stats: Dict[str, int] = {}

            self._init_chromadb()
            if self._vector_available:
                self._auto_ingest()

            logger.info(
                "MedicalRAGManager v%s ready | vector=%s | docs=%d",
                self.VERSION,
                self._vector_available,
                self._collection.count() if self._collection else len(GUIDELINE_RAG),
            )

    # ═══════════════════════════════════════════════════════════════════════════
    #  INITIALISATION
    # ═══════════════════════════════════════════════════════════════════════════

    def _init_chromadb(self) -> None:
        if not CHROMA_AVAILABLE:
            logger.warning("chromadb not installed — vector features disabled")
            self._vector_available = False
            return

        try:
            embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
                model_name=EMBEDDING_MODEL
            )
            client = chromadb.PersistentClient(path=self._db_path)
            self._collection = client.get_or_create_collection(
                name             = COLLECTION_NAME,
                embedding_function = embedding_fn,
                metadata         = {
                    "hnsw:space"      : "cosine",
                    "hnsw:M"          : 16,
                    "hnsw:construction_ef": 100,
                },
            )
            self._ingestion = IngestionEngine(self._collection)
            self._vector_available = True
            logger.info(
                "ChromaDB initialised | path=%s | existing_docs=%d",
                self._db_path, self._collection.count(),
            )
        except BaseException as exc:
            logger.error(
                "ChromaDB init failed — keyword fallback active | error=%s", exc
            )
            self._vector_available = False
            self._collection = None
            self._ingestion   = None

    def _auto_ingest(self) -> None:
        """Converts GUIDELINE_RAG dict into GuidelineDocument objects and ingests."""
        if not GUIDELINE_RAG:
            logger.warning("medical_kb.GUIDELINE_RAG is empty — no guidelines to ingest")
            return

        documents: List[GuidelineDocument] = []
        for gid, value in GUIDELINE_RAG.items():
            doc = self._parse_kb_entry(gid, value)
            if doc:
                documents.append(doc)

        if not documents:
            return

        stats = self._ingestion.ingest(documents)
        self._ingest_stats = stats
        logger.info(
            "Auto-ingest complete | inserted=%d | updated=%d | skipped=%d | failed=%d",
            stats["inserted"], stats["updated"], stats["skipped"], stats["failed"],
        )

    def _parse_kb_entry(self, gid: str, value: Any) -> Optional[GuidelineDocument]:
        """
        Parses a GUIDELINE_RAG entry into a GuidelineDocument.

        Supports two KB formats:
          1. Simple string:  {"cardiac_001": "Guideline text..."}
          2. Rich dict:      {"cardiac_001": {"content": "...", "source": "ESC", ...}}
        """
        try:
            if isinstance(value, str):
                # Simple format — infer category from ID prefix
                category = gid.split("_")[0].lower() if "_" in gid else "general"
                return GuidelineDocument(
                    guideline_id = gid,
                    content      = value,
                    category     = category if category in VALID_CATEGORIES else "general",
                )
            elif isinstance(value, dict):
                content = value.get("content") or value.get("text") or str(value)
                return GuidelineDocument(
                    guideline_id    = gid,
                    content         = content,
                    source          = value.get("source", "Unknown"),
                    category        = value.get("category", "general"),
                    urgency_tier    = value.get("urgency_tier", "routine"),
                    icd10_codes     = value.get("icd10_codes", []),
                    evidence_level  = value.get("evidence_level", "unknown"),
                    publication_year= value.get("publication_year", 0),
                    version         = value.get("version", "1.0"),
                )
        except Exception as exc:
            logger.warning("Failed to parse KB entry '%s': %s", gid, exc)
        return None

    # ═══════════════════════════════════════════════════════════════════════════
    #  PUBLIC API — RETRIEVAL
    # ═══════════════════════════════════════════════════════════════════════════

    def retrieve(
        self,
        query         : str,
        n_results     : int = DEFAULT_N_RESULTS,
        category      : Optional[str] = None,
        urgency_tier  : Optional[str] = None,
        min_confidence: float = 0.0,
        include_sources: bool = True,
    ) -> RAGResult:
        """
        Full structured retrieval with metadata filtering and scoring.

        Args:
            query          : Clinical query string
            n_results      : Max results to return (capped at MAX_N_RESULTS)
            category       : Filter by guideline category (e.g. "cardiac")
            urgency_tier   : Filter by urgency tier (e.g. "emergency")
            min_confidence : Minimum relevance confidence (0.0–1.0) to include
            include_sources: Whether to include [Source: X] in context text

        Returns:
            RAGResult with context_text ready for LLM prompt injection
        """
        if not query or not query.strip():
            return self._empty_result(query or "", "Empty query provided")

        query         = query.strip()
        n_results     = min(n_results, MAX_N_RESULTS)
        filters       = {}
        t_start       = time.perf_counter()

        if self._vector_available and self._collection and self._collection.count() > 0:
            result = self._vector_retrieve(
                query, n_results, category, urgency_tier, min_confidence,
                include_sources, filters
            )
        else:
            logger.warning("Vector DB unavailable — keyword fallback | query='%s'", query[:60])
            result = self._keyword_retrieve(query, n_results, include_sources)

        result.latency_ms = int((time.perf_counter() - t_start) * 1000)
        logger.info(
            "RAG retrieve | mode=%s | results=%d | confidence_min=%.2f | latency=%dms | query='%s'",
            result.retrieval_mode, result.total_retrieved,
            min_confidence, result.latency_ms, query[:60],
        )
        return result

    def retrieve_context(
        self,
        query         : str,
        n_results     : int = DEFAULT_N_RESULTS,
        category      : Optional[str] = None,
        urgency_tier  : Optional[str] = None,
        min_confidence: float = 0.30,
    ) -> str:
        """
        Backward-compatible API (drop-in for old retrieve_context).
        Returns formatted string for direct LLM prompt injection.
        """
        result = self.retrieve(
            query          = query,
            n_results      = n_results,
            category       = category,
            urgency_tier   = urgency_tier,
            min_confidence = min_confidence,
        )
        return result.context_text

    # ═══════════════════════════════════════════════════════════════════════════
    #  PUBLIC API — MANAGEMENT
    # ═══════════════════════════════════════════════════════════════════════════

    def add_guidelines(self, documents: List[GuidelineDocument]) -> Dict[str, int]:
        """
        Add or update guidelines in the vector store.
        Uses incremental ingestion — unchanged documents are skipped.
        """
        if not self._vector_available or not self._ingestion:
            logger.warning("Cannot add guidelines — vector DB not available")
            return {"inserted": 0, "updated": 0, "skipped": len(documents), "failed": 0}

        stats = self._ingestion.ingest(documents)
        logger.info(
            "Guidelines added | inserted=%d | updated=%d | skipped=%d",
            stats["inserted"], stats["updated"], stats["skipped"],
        )
        return stats

    def delete_guideline(self, guideline_id: str) -> bool:
        """Logically delete a guideline from the vector store."""
        if not self._collection:
            return False
        try:
            self._collection.delete(ids=[guideline_id])
            logger.info("Guideline deleted | id=%s", guideline_id)
            return True
        except Exception as exc:
            logger.error("Delete failed | id=%s | error=%s", guideline_id, exc)
            return False

    def get_all_categories(self) -> List[str]:
        """Returns list of distinct categories present in the vector store."""
        if not self._collection or self._collection.count() == 0:
            return list(VALID_CATEGORIES)
        try:
            all_meta = self._collection.get(include=["metadatas"])
            categories = {
                m.get("category", "general")
                for m in (all_meta.get("metadatas") or [])
            }
            return sorted(categories)
        except Exception:
            return list(VALID_CATEGORIES)

    def get_stats(self) -> Dict[str, Any]:
        """Returns collection statistics for monitoring."""
        doc_count = self._collection.count() if self._collection else 0
        return {
            "vector_available"  : self._vector_available,
            "collection_name"   : COLLECTION_NAME,
            "embedding_model"   : EMBEDDING_MODEL,
            "document_count"    : doc_count,
            "kb_size"           : len(GUIDELINE_RAG),
            "last_ingest_stats" : self._ingest_stats,
            "db_path"           : self._db_path,
            "version"           : self.VERSION,
        }

    def health_check(self) -> Dict[str, Any]:
        """Used by Orchestrator GET /agents/status."""
        stats = self.get_stats()
        status = "healthy" if self._vector_available else "degraded_keyword_fallback"
        return {
            "component" : "MedicalRAGManager",
            "version"   : self.VERSION,
            "status"    : status,
            **stats,
            "timestamp" : datetime.now(timezone.utc).isoformat(),
        }

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL — VECTOR RETRIEVAL
    # ═══════════════════════════════════════════════════════════════════════════

    def _vector_retrieve(
        self,
        query         : str,
        n_results     : int,
        category      : Optional[str],
        urgency_tier  : Optional[str],
        min_confidence: float,
        include_sources: bool,
        filters       : Dict,
    ) -> RAGResult:

        where_clause = self._build_where_clause(category, urgency_tier)
        if where_clause:
            filters = {k: v for k, v in where_clause.items() if k != "$and" or v}

        try:
            query_kwargs: Dict[str, Any] = {
                "query_texts": [query],
                "n_results"  : min(n_results + 2, self._collection.count()),
                "include"    : ["documents", "metadatas", "distances"],
            }
            if where_clause:
                query_kwargs["where"] = where_clause

            results = self._collection.query(**query_kwargs)

        except Exception as exc:
            logger.error("ChromaDB query failed: %s — keyword fallback", exc)
            return self._keyword_retrieve(query, n_results, include_sources)

        docs      = results.get("documents", [[]])[0] or []
        metas     = results.get("metadatas", [[]])[0] or []
        distances = results.get("distances", [[]])[0] or []

        if not docs:
            return self._empty_result(query, "No matching guidelines found")

        # Build RetrievedGuideline objects with scoring
        guidelines: List[RetrievedGuideline] = []
        for rank, (doc, meta, dist) in enumerate(zip(docs, metas, distances), start=1):
            confidence, label = self._distance_to_confidence(dist)
            if confidence < min_confidence:
                continue
            icd10 = [c.strip() for c in meta.get("icd10_codes", "").split(",") if c.strip()]
            guidelines.append(RetrievedGuideline(
                guideline_id    = meta.get("guideline_id", f"doc_{rank}"),
                content         = doc,
                source          = meta.get("source", "Unknown"),
                category        = meta.get("category", "general"),
                urgency_tier    = meta.get("urgency_tier", "routine"),
                evidence_level  = meta.get("evidence_level", "unknown"),
                icd10_codes     = icd10,
                distance        = round(dist, 4),
                confidence      = confidence,
                confidence_label= label,
                rank            = rank,
            ))

        context_text = self._format_context(guidelines, include_sources)
        return RAGResult(
            query               = query,
            retrieved_guidelines= guidelines,
            context_text        = context_text,
            total_retrieved     = len(guidelines),
            retrieval_mode      = "vector",
            latency_ms          = 0,
            filters_applied     = filters,
            timestamp           = datetime.now(timezone.utc).isoformat(),
        )

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL — KEYWORD FALLBACK
    # ═══════════════════════════════════════════════════════════════════════════

    def _keyword_retrieve(
        self,
        query          : str,
        n_results      : int,
        include_sources: bool,
    ) -> RAGResult:

        scored = self._fallback.retrieve(query, n_results)
        if not scored:
            return self._empty_result(query, "No guidelines matched (keyword fallback)")

        guidelines: List[RetrievedGuideline] = []
        for rank, (gid, content, score) in enumerate(scored, start=1):
            confidence, label = score, ("Moderate" if score > 0.1 else "Low")
            guidelines.append(RetrievedGuideline(
                guideline_id    = gid,
                content         = content,
                source          = "KB_Fallback",
                category        = gid.split("_")[0] if "_" in gid else "general",
                urgency_tier    = "unknown",
                evidence_level  = "unknown",
                icd10_codes     = [],
                distance        = round(1 - score, 4),
                confidence      = round(score, 4),
                confidence_label= label,
                rank            = rank,
            ))

        context_text = self._format_context(guidelines, include_sources)
        context_text = "[KEYWORD FALLBACK — vector DB unavailable]\n\n" + context_text

        return RAGResult(
            query               = query,
            retrieved_guidelines= guidelines,
            context_text        = context_text,
            total_retrieved     = len(guidelines),
            retrieval_mode      = "keyword_fallback",
            latency_ms          = 0,
            filters_applied     = {},
            timestamp           = datetime.now(timezone.utc).isoformat(),
        )

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL — HELPERS
    # ═══════════════════════════════════════════════════════════════════════════

    def _build_where_clause(
        self,
        category    : Optional[str],
        urgency_tier: Optional[str],
    ) -> Optional[Dict]:
        """Build ChromaDB $and where clause from optional filters."""
        conditions: List[Dict] = []
        if category and category.lower() in VALID_CATEGORIES:
            conditions.append({"category": {"$eq": category.lower()}})
        if urgency_tier and urgency_tier.lower() in VALID_URGENCY_TIERS and urgency_tier.lower() != "all":
            conditions.append({"urgency_tier": {"$eq": urgency_tier.lower()}})
        if not conditions:
            return None
        if len(conditions) == 1:
            return conditions[0]
        return {"$and": conditions}

    @staticmethod
    def _distance_to_confidence(distance: float) -> Tuple[float, str]:
        """Maps cosine distance (0.0–2.0) to a confidence score and label."""
        for threshold, confidence, label in DISTANCE_CONFIDENCE_MAP:
            if distance <= threshold:
                return confidence, label
        return 0.10, "Very Low"

    @staticmethod
    def _format_context(
        guidelines    : List[RetrievedGuideline],
        include_sources: bool,
    ) -> str:
        """
        Formats retrieved guidelines as a numbered context block
        suitable for LLM prompt injection.
        """
        if not guidelines:
            return "No relevant clinical guidelines retrieved."

        parts: List[str] = []
        for g in guidelines:
            header_parts = [f"[{g.rank}]"]
            if include_sources:
                meta_parts = [f"Source: {g.source}"]
                if g.category != "general":
                    meta_parts.append(f"Category: {g.category.title()}")
                if g.evidence_level not in ("unknown", ""):
                    meta_parts.append(f"Evidence: Level {g.evidence_level.upper()}")
                if g.icd10_codes:
                    meta_parts.append(f"ICD-10: {', '.join(g.icd10_codes[:3])}")
                meta_parts.append(f"Relevance: {g.confidence_label} ({g.confidence:.0%})")
                header_parts.append(f"({', '.join(meta_parts)})")

            parts.append(" ".join(header_parts) + "\n" + g.content.strip())

        return "\n\n---\n\n".join(parts)

    @staticmethod
    def _empty_result(query: str, reason: str) -> RAGResult:
        return RAGResult(
            query               = query,
            retrieved_guidelines= [],
            context_text        = f"No relevant clinical guidelines found. Reason: {reason}",
            total_retrieved     = 0,
            retrieval_mode      = "empty",
            latency_ms          = 0,
            filters_applied     = {},
            timestamp           = datetime.now(timezone.utc).isoformat(),
        )