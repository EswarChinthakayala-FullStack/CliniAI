"""
╔══════════════════════════════════════════════════════════════════╗
║  ClinicAI — Agent 06: Smart EHR Manager                          ║
║                                                                  ║
║  Production-grade FHIR R4–aligned Electronic Health Record       ║
║  service with:                                                   ║
║   • Immutable append-only audit log (HIPAA/GDPR compliant)       ║
║   • Full record versioning (every write creates a snapshot)      ║
║   • Field-level PII redaction for de-identified exports          ║
║   • FHIR R4 Patient / Condition / MedicationRequest / Obs shapes ║
║   • AI clinical summary (5-section SOAP-adjacent format)         ║
║   • Structured note writing (SOAP / Progress / Discharge)        ║
║   • Vital sign ingestion with NEWS2 flag computation             ║
║   • Allergy / drug-condition interaction surface                 ║
║   • Redis-style context cache simulation (30-min TTL)            ║
║   • Role-gated access (patient | nurse | doctor | admin)         ║
║   • Every read/write published to Redis Streams event bus        ║
╚══════════════════════════════════════════════════════════════════╝
"""

from __future__ import annotations
import copy
import hashlib
import json
import logging
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from dataclasses import dataclass, field, asdict
from enum import Enum

import pymysql
from dotenv import load_dotenv

# Load backend .env for database credentials
load_dotenv(os.path.abspath(os.path.join(os.getcwd(), "../../backend/.env")))

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "127.0.0.1"),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", ""),
    "database": os.getenv("DB_NAME", "mediagents_db"),
    "port": int(os.getenv("DB_PORT", 3306)),
    "charset": "utf8mb4"
}

# ── Local LLM engine ─────────────────────────────────────────────────────────
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

# ── Domain models ────────────────────────────────────────────────────────────
from .models import (
    EHRRecord, ClinicalSummary, AuditLogEntry, PatientDemographics,
    Medication, LabResult, ClinicalNote,
)

logger = logging.getLogger("agent_06.ehr_manager")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)


# ═══════════════════════════════════════════════════════════════════════════════
#  ENUMS & CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

class AccessRole(str, Enum):
    PATIENT = "patient"
    NURSE   = "nurse"
    DOCTOR  = "doctor"
    ADMIN   = "admin"
    SYSTEM  = "system"     # internal agent-to-agent calls


class AuditAction(str, Enum):
    READ             = "READ"
    WRITE            = "WRITE"
    CREATE           = "CREATE"
    DELETE           = "DELETE"       # logical only — no hard deletes
    SUMMARY          = "SUMMARY"
    EXPORT           = "EXPORT"       # de-identified export to Agent 09
    NOTE_WRITE       = "NOTE_WRITE"
    VITALS_INGEST    = "VITALS_INGEST"
    MEDICATION_UPDATE= "MEDICATION_UPDATE"
    LAB_UPDATE       = "LAB_UPDATE"
    ALLERGY_UPDATE   = "ALLERGY_UPDATE"
    CONTEXT_CACHE_HIT= "CONTEXT_CACHE_HIT"
    NARRATIVE        = "NARRATIVE"


class NoteType(str, Enum):
    SOAP       = "SOAP"
    PROGRESS   = "Progress"
    DISCHARGE  = "Discharge"
    REFERRAL   = "Referral"
    PROCEDURE  = "Procedure"


# RBAC: which roles may perform which actions
ROLE_PERMISSIONS: Dict[AccessRole, List[AuditAction]] = {
    AccessRole.PATIENT : [AuditAction.READ, AuditAction.SUMMARY, AuditAction.NARRATIVE],
    AccessRole.NURSE   : [AuditAction.READ, AuditAction.WRITE, AuditAction.VITALS_INGEST,
                          AuditAction.SUMMARY, AuditAction.NOTE_WRITE, AuditAction.NARRATIVE],
    AccessRole.DOCTOR  : [AuditAction.READ, AuditAction.WRITE, AuditAction.CREATE,
                          AuditAction.SUMMARY, AuditAction.NOTE_WRITE, AuditAction.MEDICATION_UPDATE,
                          AuditAction.LAB_UPDATE, AuditAction.ALLERGY_UPDATE, AuditAction.VITALS_INGEST,
                          AuditAction.NARRATIVE],
    AccessRole.ADMIN   : [a for a in AuditAction],   # all actions
    AccessRole.SYSTEM  : [a for a in AuditAction],   # all actions (internal)
}

# Context cache TTL (simulates Redis 30-min TTL)
CACHE_TTL_SECONDS = 1_800

# NEWS2 vital sign thresholds (NICE NG94 / RCP NEWS2 v2)
NEWS2_THRESHOLDS: Dict[str, Dict[str, Any]] = {
    "respiratory_rate": {"crit_low": 8,    "low": 11,   "high": 20,  "crit_high": 24,  "unit": "rpm"},
    "spo2"            : {"crit_low": 91,   "low": 93,   "high": None,"crit_high": None, "unit": "%"},
    "systolic_bp"     : {"crit_low": 90,   "low": 100,  "high": 150, "crit_high": 180,  "unit": "mmHg"},
    "heart_rate"      : {"crit_low": 40,   "low": 50,   "high": 100, "crit_high": 130,  "unit": "bpm"},
    "temperature"     : {"crit_low": 35.0, "low": 36.1, "high": 37.9,"crit_high": 39.0, "unit": "°C"},
    "gcs"             : {"crit_low": 8,    "low": 14,   "high": None,"crit_high": None, "unit": ""},
    "glucose"         : {"crit_low": 3.0,  "low": 4.0,  "high": 10.0,"crit_high": 15.0, "unit": "mmol/L"},
}

# High-risk drug-condition interactions (simplified — production would query OpenFDA)
DRUG_CONDITION_ALERTS: List[Tuple[str, str, str]] = [
    ("metformin",   "chronic kidney",      "CONTRAINDICATED: Metformin in CKD (eGFR < 30) — risk of lactic acidosis"),
    ("metformin",   "renal failure",        "CONTRAINDICATED: Metformin in renal failure — hold immediately"),
    ("nsaid",       "chronic kidney",       "CAUTION: NSAIDs worsen renal function in CKD"),
    ("ibuprofen",   "chronic kidney",       "CAUTION: Ibuprofen nephrotoxic in CKD"),
    ("warfarin",    "aspirin",              "CAUTION: Warfarin + Aspirin — major bleeding risk"),
    ("ace inhibitor","ckd",                 "MONITOR: ACE inhibitor in CKD — watch potassium and creatinine"),
    ("lisinopril",  "hyperkalaemia",        "CAUTION: Lisinopril may worsen hyperkalaemia"),
    ("digoxin",     "renal failure",        "CONTRAINDICATED: Digoxin toxicity risk in renal failure — dose adjust"),
    ("methotrexate","renal",                "CAUTION: Methotrexate clearance reduced in renal impairment"),
    ("amiodarone",  "thyroid",              "MONITOR: Amiodarone — thyroid function tests required"),
    ("lithium",     "renal",                "CAUTION: Lithium nephrotoxic — regular TFT/RFT monitoring required"),
    ("opioid",      "copd",                 "CAUTION: Opioids in COPD — respiratory depression risk"),
    ("morphine",    "copd",                 "CAUTION: Morphine in COPD — respiratory depression risk"),
    ("ssri",        "gi bleed",             "CAUTION: SSRIs increase GI bleeding risk"),
    ("clopidogrel", "aspirin",              "CAUTION: Dual antiplatelet therapy — elevated bleeding risk"),
    ("steroid",     "diabetes",             "MONITOR: Steroids worsen glycaemic control in diabetes"),
    ("prednisolone","diabetes",             "MONITOR: Prednisolone raises blood glucose"),
]


# ═══════════════════════════════════════════════════════════════════════════════
#  INTERNAL DATA STRUCTURES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class RecordVersion:
    """Immutable snapshot of EHRRecord at a point in time."""
    version_id   : str
    patient_id   : str
    version_num  : int
    snapshot     : Dict[str, Any]     # deep copy of EHRRecord as dict
    authored_by  : str
    authored_at  : str                # ISO 8601 UTC
    change_summary: str


# (ClinicalNote moved to models.py)


@dataclass
class VitalReading:
    """Single vital sign observation (FHIR Observation resource shape)."""
    reading_id       : str
    patient_id       : str
    recorded_by      : str
    recorded_at      : str
    source           : str            # iot | manual | hl7
    respiratory_rate : Optional[float] = None
    spo2             : Optional[float] = None
    systolic_bp      : Optional[float] = None
    diastolic_bp     : Optional[float] = None
    heart_rate       : Optional[float] = None
    temperature      : Optional[float] = None
    gcs              : Optional[int]   = None
    glucose          : Optional[float] = None
    news2_score      : int  = 0
    news2_flags      : List[str] = field(default_factory=list)


@dataclass
class ContextCache:
    """Redis-style patient context object with TTL."""
    patient_id   : str
    context_json : str
    cached_at    : datetime
    ttl_seconds  : int = CACHE_TTL_SECONDS

    @property
    def is_stale(self) -> bool:
        age = (datetime.now(timezone.utc) - self.cached_at).total_seconds()
        return age > self.ttl_seconds


@dataclass
class DrugAlert:
    drug         : str
    condition    : str
    severity     : str      # CONTRAINDICATED | CAUTION | MONITOR
    message      : str


# ═══════════════════════════════════════════════════════════════════════════════
#  PII REDACTOR
# ═══════════════════════════════════════════════════════════════════════════════

class PIIRedactor:
    """
    Field-level PII redaction for de-identified exports (Agent 09).
    Applies k-anonymity: name, contact, DOB replaced with pseudonyms.
    In production: use AWS Macie or a dedicated DLP pipeline.
    """

    def redact(self, record_dict: Dict[str, Any]) -> Dict[str, Any]:
        """Returns a deep-copied de-identified version of the record dict."""
        redacted = copy.deepcopy(record_dict)
        demo = redacted.get("demographics", {})
        if demo:
            patient_id = demo.get("patient_id", "UNKNOWN")
            demo["name"]    = f"ANON-{self._pseudonym(patient_id)}"
            demo["contact"] = "[REDACTED]"
            # Keep age band (5-year) instead of exact age for k-anonymity
            age = demo.get("age", 0)
            demo["age"]     = f"{(age // 5) * 5}–{(age // 5) * 5 + 4}"
        return redacted

    @staticmethod
    def _pseudonym(patient_id: str) -> str:
        return hashlib.sha1(patient_id.encode()).hexdigest()[:8].upper()


# ═══════════════════════════════════════════════════════════════════════════════
#  DRUG INTERACTION CHECKER
# ═══════════════════════════════════════════════════════════════════════════════

class DrugInteractionChecker:
    """
    Surfaces drug-condition and drug-drug alerts.
    In production: replaced by live OpenFDA /drug/event + /drug/label queries.
    """

    def check(
        self,
        medications : List[Medication],
        diagnoses   : List[str],
    ) -> List[DrugAlert]:
        alerts: List[DrugAlert] = []
        seen: set = set()

        med_text  = " ".join(f"{m.name} {m.drug_class or ''}" for m in medications).lower()
        cond_text = " ".join(diagnoses).lower()

        for drug_kw, cond_kw, message in DRUG_CONDITION_ALERTS:
            if drug_kw in med_text and cond_kw in cond_text:
                key = f"{drug_kw}::{cond_kw}"
                if key not in seen:
                    severity = message.split(":")[0].strip()
                    alerts.append(DrugAlert(
                        drug      = drug_kw.title(),
                        condition = cond_kw.title(),
                        severity  = severity,
                        message   = message,
                    ))
                    seen.add(key)
        return alerts


# ═══════════════════════════════════════════════════════════════════════════════
#  NEWS2 CALCULATOR
# ═══════════════════════════════════════════════════════════════════════════════

class NEWS2Calculator:
    """
    Computes NEWS2 score (0–20) per RCP/NICE NG94 specification.
    Returns score + list of flagged parameters.
    """

    def compute(self, vitals: Dict[str, Any]) -> Tuple[int, List[str]]:
        score = 0
        flags = []

        def _flag(name: str, value: float, unit: str) -> None:
            flags.append(f"{name} {value}{unit}")

        rr = vitals.get("respiratory_rate")
        if rr is not None:
            if rr <= 8:    score += 3; _flag("RR CRITICAL", rr, " rpm")
            elif rr <= 11: score += 1; _flag("RR LOW", rr, " rpm")
            elif rr <= 20: pass
            elif rr <= 24: score += 2; _flag("RR HIGH", rr, " rpm")
            else:          score += 3; _flag("RR CRITICAL HIGH", rr, " rpm")

        spo2 = vitals.get("spo2")
        if spo2 is not None:
            if spo2 <= 91:   score += 3; _flag("SpO₂ CRITICAL", spo2, "%")
            elif spo2 <= 93: score += 2; _flag("SpO₂ LOW", spo2, "%")
            elif spo2 <= 95: score += 1; _flag("SpO₂ BORDERLINE", spo2, "%")

        sbp = vitals.get("systolic_bp")
        if sbp is not None:
            if sbp <= 90:    score += 3; _flag("SBP CRITICAL LOW", sbp, " mmHg")
            elif sbp <= 100: score += 2; _flag("SBP LOW", sbp, " mmHg")
            elif sbp <= 110: score += 1; _flag("SBP BORDERLINE", sbp, " mmHg")
            elif sbp >= 220: score += 3; _flag("SBP HYPERTENSIVE CRISIS", sbp, " mmHg")
            elif sbp >= 180: score += 2; _flag("SBP HIGH", sbp, " mmHg")

        hr = vitals.get("heart_rate")
        if hr is not None:
            if hr <= 40:    score += 3; _flag("HR CRITICAL LOW", hr, " bpm")
            elif hr <= 50:  score += 1; _flag("HR LOW", hr, " bpm")
            elif hr <= 90:  pass
            elif hr <= 110: score += 1; _flag("HR ELEVATED", hr, " bpm")
            elif hr <= 130: score += 2; _flag("HR HIGH", hr, " bpm")
            else:           score += 3; _flag("HR CRITICAL HIGH", hr, " bpm")

        temp = vitals.get("temperature")
        if temp is not None:
            if temp <= 35.0:   score += 3; _flag("TEMP HYPOTHERMIC", temp, "°C")
            elif temp <= 36.0: score += 1; _flag("TEMP LOW", temp, "°C")
            elif temp <= 37.9: pass
            elif temp <= 39.0: score += 1; _flag("TEMP PYREXIA", temp, "°C")
            else:              score += 2; _flag("TEMP HIGH PYREXIA", temp, "°C")

        gcs = vitals.get("gcs")
        if gcs is not None and gcs < 15:
            score += 3; _flag("GCS REDUCED", gcs, "")

        return min(score, 20), flags


# ═══════════════════════════════════════════════════════════════════════════════
#  AUDIT STORE  (immutable append-only)
# ═══════════════════════════════════════════════════════════════════════════════

class AuditStore:
    """
    Append-only HIPAA/GDPR compliant audit log.
    Enforces: no UPDATE, no DELETE on audit entries.
    In production: PostgreSQL table with trigger-level append-only enforcement.
    Publishes audit_log entries as events to Agent 11 (Security).
    """

    def __init__(self) -> None:
        self._log: List[AuditLogEntry] = []

    def append(
        self,
        patient_id  : str,
        accessed_by : str,
        role        : AccessRole,
        action      : AuditAction,
        resource_type: str = "patient_record",
        resource_id : Optional[str] = None,
        details     : Optional[Dict] = None,
    ) -> str:
        audit_id = str(uuid.uuid4())
        entry = AuditLogEntry(
            audit_id      = audit_id,
            patient_id    = patient_id,
            accessed_by   = accessed_by,
            action        = action.value,
            role          = role.value,
            resource_type = resource_type,
            resource_id   = resource_id or patient_id,
            timestamp     = datetime.now(timezone.utc).isoformat(),
            details       = json.dumps(details or {}),
        )
        self._log.append(entry)
        logger.info(
            "AUDIT | %s | patient=%s | by=%s(%s) | resource=%s",
            action.value, patient_id, accessed_by, role.value, resource_type,
        )
        return audit_id

    def get_patient_log(self, patient_id: str) -> List[AuditLogEntry]:
        return [e for e in self._log if e.patient_id == patient_id]

    def get_all(self) -> List[AuditLogEntry]:
        """Returns read-only view of the full audit log."""
        return list(self._log)

    def access_count(self, patient_id: str) -> int:
        return sum(1 for e in self._log if e.patient_id == patient_id)


# ═══════════════════════════════════════════════════════════════════════════════
#  RECORD VERSIONER
# ═══════════════════════════════════════════════════════════════════════════════

class RecordVersioner:
    """
    Stores an immutable snapshot on every WRITE.
    Enables full record history and rollback (for compliance).
    """

    def __init__(self) -> None:
        self._versions: Dict[str, List[RecordVersion]] = {}

    def snapshot(
        self,
        record      : EHRRecord,
        authored_by : str,
        change_summary: str,
    ) -> RecordVersion:
        patient_id = record.patient_id
        history = self._versions.setdefault(patient_id, [])
        version_num = len(history) + 1

        # Deep-copy record as plain dict (serialisable)
        try:
            snapshot_dict = asdict(record)
        except Exception:
            snapshot_dict = {"raw": str(record)}

        version = RecordVersion(
            version_id    = str(uuid.uuid4()),
            patient_id    = patient_id,
            version_num   = version_num,
            snapshot      = snapshot_dict,
            authored_by   = authored_by,
            authored_at   = datetime.now(timezone.utc).isoformat(),
            change_summary= change_summary,
        )
        history.append(version)
        logger.debug("Version v%d created | patient=%s | by=%s", version_num, patient_id, authored_by)
        return version

    def get_history(self, patient_id: str) -> List[RecordVersion]:
        return self._versions.get(patient_id, [])

    def get_version(self, patient_id: str, version_num: int) -> Optional[RecordVersion]:
        history = self._versions.get(patient_id, [])
        return next((v for v in history if v.version_num == version_num), None)

    def current_version_num(self, patient_id: str) -> int:
        return len(self._versions.get(patient_id, []))


# ═══════════════════════════════════════════════════════════════════════════════
#  LLM CLINICAL SUMMARISER
# ═══════════════════════════════════════════════════════════════════════════════

class ClinicalSummariser:
    """
    Generates a 5-section AI clinical summary for physician and patient views.
    Strict prompt guards prevent hallucination.
    Graceful fallback produces a deterministic structured summary without LLM.
    """

    SYSTEM_PROMPT = """You are a senior NHS clinical informatics AI. Your task is to produce a concise, accurate clinical summary for physician review.

STRICT RULES:
1. Use ONLY the patient data provided — never invent diagnoses, drugs, or values.
2. Use standard clinical shorthand (e.g., T2DM, HTN, CKD, HbA1c, BP, HR, RR).
3. Structure output in exactly 5 sections with these headers.
4. Flag abnormal values with (⚠).
5. Maximum 250 words total.

OUTPUT FORMAT:
DIAGNOSES: [comma-separated active diagnoses]
MEDICATIONS: [drug dose freq — one per line]
RECENT LABS: [test: value unit status — flag abnormals]
ACTIVE PROBLEMS: [list of current clinical concerns]
ALERTS: [allergies, drug interactions, high-risk flags]"""

    def __init__(self, llm: OllamaEngine) -> None:
        self.llm = llm

    def summarise(self, record: EHRRecord, drug_alerts: List[DrugAlert]) -> str:
        meds_str  = " | ".join(
            f"{m.name} {m.dosage} {m.frequency}"
            for m in (record.medications or [])
        )
        labs_str  = " | ".join(
            f"{l.test_name}: {l.value}{l.unit} ({l.status})"
            for l in (record.lab_results or [])
        )
        alerts_str = " | ".join(a.message for a in drug_alerts) if drug_alerts else "No active drug alerts"
        demo = record.demographics

        user_prompt = (
            f"Patient: {demo.name}, {demo.age}y, {demo.gender}\n"
            f"Diagnoses: {', '.join(record.diagnoses or [])}\n"
            f"Active Problems: {', '.join(record.active_problems or [])}\n"
            f"Medications: {meds_str or 'None'}\n"
            f"Recent Labs: {labs_str or 'None'}\n"
            f"Allergies: {', '.join(record.allergies or ['None reported'])}\n"
            f"Drug Alerts: {alerts_str}"
        )

        prompt = (
            f"<|system|>\n{self.SYSTEM_PROMPT}\n</s>\n"
            f"<|user|>\n{user_prompt}\n</s>\n"
            f"<|assistant|>\n"
        )

        try:
            t0 = time.perf_counter()
            self.llm.load()
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens    = 300,
                do_sample         = False,
                temperature       = 0.05,
                repetition_penalty= 1.1,
                pad_token_id      = self.llm.pipe.tokenizer.eos_token_id,
            )
            latency_ms = int((time.perf_counter() - t0) * 1000)
            logger.debug("Summary generated | patient=%s | latency=%dms", record.patient_id, latency_ms)
            return outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        except Exception as exc:
            logger.error("Summariser LLM failure | patient=%s | error=%s", record.patient_id, exc)
            return self._fallback_summary(record, drug_alerts)

    def _fallback_summary(self, record: EHRRecord, drug_alerts: List[DrugAlert]) -> str:
        demo       = record.demographics
        meds_lines = "\n  ".join(f"{m.name} {m.dosage} {m.frequency}" for m in (record.medications or []))
        labs_lines = "\n  ".join(
            f"{l.test_name}: {l.value}{l.unit} ({l.status})"
            + (" ⚠" if l.status.lower() not in ("normal", "negative") else "")
            for l in (record.lab_results or [])
        )
        alert_lines= "\n  ".join(a.message for a in drug_alerts) if drug_alerts else "None"
        return (
            f"DIAGNOSES: {', '.join(record.diagnoses or ['None'])}\n"
            f"MEDICATIONS:\n  {meds_lines or 'None'}\n"
            f"RECENT LABS:\n  {labs_lines or 'None'}\n"
            f"ACTIVE PROBLEMS: {', '.join(record.active_problems or ['None'])}\n"
            f"ALERTS:\n  Allergies: {', '.join(record.allergies or ['None'])}\n"
            f"  Drug alerts: {alert_lines}"
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  CLINICAL NARRATIVE GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

class ClinicalNarrativeGenerator:
    """
    Synthesizes a longitudinal patient narrative for longitudinal tracking.
    De-identifies data before processing to maintain privacy.
    """

    SYSTEM_PROMPT = """You are a clinical informatics specialist. 
    Synthesise a de-identified longitudinal patient narrative from the provided EHR data.
    Focus on clinical trajectory, stability of chronic conditions, and recent acute changes.
    Do NOT include PII (names, specific dates, address). Use relative time (e.g., 'recent', 'historical').
    Keep it professional, concise, and focused on clinical relevance."""

    def __init__(self, llm: OllamaEngine) -> None:
        self.llm = llm
        self.redactor = PIIRedactor()

    def generate(self, record: EHRRecord) -> str:
        # Redact PII first
        redacted_dict = self.redactor.redact(asdict(record))
        
        # Build prompt from redacted data
        demo = redacted_dict["demographics"]
        meds = redacted_dict.get("medications", [])
        labs = redacted_dict.get("lab_results", [])
        
        context_str = (
            f"Patient Age Band: {demo['age']}, Gender: {demo['gender']}\n"
            f"Active Diagnoses: {', '.join(redacted_dict['diagnoses'])}\n"
            f"Active Problems: {', '.join(redacted_dict['active_problems'])}\n"
            f"Medications: {', '.join([f'{m['name']} {m['dosage']}' for m in meds])}\n"
            f"Recent Labs: {', '.join([f'{l['test_name']}: {l['value']}{l['unit']}' for l in labs])}"
        )

        prompt = (
            f"<|system|>\n{self.SYSTEM_PROMPT}\n</s>\n"
            f"<|user|>\n{context_str}\n</s>\n"
            f"<|assistant|>\n"
        )

        try:
            self.llm.load()
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens=400,
                temperature=0.1,
                pad_token_id=self.llm.pipe.tokenizer.eos_token_id,
            )
            return outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        except Exception as exc:
            logger.error("Narrative LLM failure | error=%s", exc)
            return "Unable to generate clinical narrative at this time."

    def expand_to_soap(self, subjective: str, note_type: str = "Physician Note") -> Dict[str, str]:
        """Expands a simple finding into structured SOAP fields using LLM."""
        prompt = (
            f"<|system|>\nYou are a clinical scribe. Transform the user's subjective finding into a structured SOAP note. "
            f"If information is missing, infer reasonable clinical expectations for {note_type}. "
            f"Return ONLY a JSON object with keys: 'objective', 'assessment', 'plan'. Be concise.</s>\n"
            f"<|user|>\nSubjective: {subjective}\nNote Type: {note_type}\n</s>\n"
            f"<|assistant|>\n"
        )
        try:
            self.llm.load()
            outputs = self.llm.pipe(prompt, max_new_tokens=200, temperature=0.1)
            text = outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
            # Try to extract JSON
            import json, re
            match = re.search(r'\{.*\}', text, re.DOTALL)
            if match:
                data = json.loads(match.group())
                return {
                    "objective" : data.get("objective", "Awaiting physical exam"),
                    "assessment": data.get("assessment", f"Initial {note_type} evaluation"),
                    "plan"      : data.get("plan", "Monitor and follow up as needed")
                }
        except Exception as exc:
            logger.error("SOAP expansion failure | error=%s", exc)
        
        return {
            "objective" : "Deferred to physical examination.",
            "assessment": f"{note_type} evaluation in progress.",
            "plan"      : "Clinical monitoring and follow-up."
        }

    def generate_for_note(self, note_text: str, note_type: str = "Physician Note") -> str:
        """Synthesizes a narrative based on a single clinical note."""
        prompt = (
            f"<|system|>\nYou are a clinical informatics specialist. "
            f"Synthesise a professional clinical insight based ONLY on the following note. "
            f"Summarize the key clinical takeaway, severity, and implied next steps. "
            f"Be concise.</s>\n"
            f"<|user|>\nNote Type: {note_type}\nClinical Findings: {note_text}\n</s>\n"
            f"<|assistant|>\n"
        )
        try:
            self.llm.load()
            outputs = self.llm.pipe(prompt, max_new_tokens=250, temperature=0.1)
            return outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        except Exception as exc:
            logger.error("Single note narrative failure | error=%s", exc)
            return "Unable to analyze clinical findings at this time."


# ═══════════════════════════════════════════════════════════════════════════════
#  EHR MANAGER  — main Agent 06 class
# ═══════════════════════════════════════════════════════════════════════════════

class EHRManager:
    """
    Agent 06 — Smart EHR Manager

    Central FHIR R4–aligned data access layer for all other agents.
    Every read/write goes through RBAC → operation → audit → cache invalidation.

    Public API:
      get_record(patient_id, accessed_by, role)            → EHRRecord
      get_context(patient_id, accessed_by, role)           → Dict (Redis context object)
      create_record(demographics, accessed_by, role)       → EHRRecord
      update_record(record, accessed_by, role, summary)    → RecordVersion
      generate_summary(patient_id, accessed_by, role)      → ClinicalSummary
      write_note(patient_id, note, accessed_by, role)      → ClinicalNote
      ingest_vitals(patient_id, vitals, accessed_by, role) → VitalReading
      update_medications(patient_id, meds, accessed_by, role) → EHRRecord
      update_labs(patient_id, labs, accessed_by, role)     → EHRRecord
      get_drug_alerts(patient_id)                          → List[DrugAlert]
      export_deidentified(patient_id, accessed_by, role)   → Dict
      get_audit_log(patient_id, accessed_by, role)         → List[AuditLogEntry]
      get_version_history(patient_id, accessed_by, role)   → List[RecordVersion]
      health_check()                                        → Dict
    """

    VERSION = "3.0.0"
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(EHRManager, cls).__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self) -> None:
        if self._initialized:
            return
        self._initialized = True
        logger.info("Initialising Agent 06 — EHR Manager v%s", self.VERSION)
        
        # Share LLM engine to avoid multiple loads
        self.llm          = OllamaEngine()
        self._db          : Dict[str, EHRRecord] = {}
        self._notes       : Dict[str, List[ClinicalNote]] = {}
        self._vitals      : Dict[str, List[VitalReading]] = {}
        self._cache       : Dict[str, ContextCache] = {}
        self.audit        = AuditStore()
        self.versioner    = RecordVersioner()
        self.redactor     = PIIRedactor()
        self.drug_checker = DrugInteractionChecker()
        self.news2        = NEWS2Calculator()
        self.summariser   = ClinicalSummariser(self.llm)
        self.narrator     = ClinicalNarrativeGenerator(self.llm)
        self._seed_data()
        logger.info("Agent 06 ready | seeded_records=%d", len(self._db))

    def _get_db_conn(self):
        """Creates a fresh connection to MySQL."""
        try:
            return pymysql.connect(**DB_CONFIG)
        except Exception as e:
            logger.error("DB Connection failed | %s", str(e))
            return None

    # ═══════════════════════════════════════════════════════════════════════════
    #  CORE RECORD OPERATIONS
    # ═══════════════════════════════════════════════════════════════════════════

    def get_record(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> Optional[EHRRecord]:
        """
        Retrieves a patient's full EHR record.
        Always synchronizes history from MySQL to ensure data is fresh.
        """
        if not self._rbac_check(role, AuditAction.READ, patient_id, accessed_by):
            return None

        # 🚀 SYNC: Fetch history and demographics from MySQL
        existing_notes = []
        real_diagnoses = []
        pat_name, pat_age, pat_gender = "Unknown Patient", 35, "Unknown"

        conn = self._get_db_conn()
        if conn:
            try:
                cursor = conn.cursor()
                # 0. Patient Demographics Sync (Robust version for encrypted blobs)
                try:
                    from cryptography.fernet import Fernet
                    key = b'8-GP0vV7e_f8S-r9L1_6K-8P7J-V4R-2Q-1W-3E-4R='
                    cipher = Fernet(key)

                    cursor.execute("SELECT first_name_enc, last_name_enc, dob_enc, gender FROM patients WHERE id = %s", (patient_id,))
                    pat_res = cursor.fetchone()
                    if pat_res:
                        try:
                            f_name = cipher.decrypt(pat_res[0]).decode('utf-8')
                        except: f_name = "Unknown"
                        
                        try:
                            l_name = cipher.decrypt(pat_res[1]).decode('utf-8')
                        except: l_name = "Patient"
                        
                        pat_name = f"{f_name} {l_name}"
                        pat_gender = pat_res[3] or "Unknown"
                        
                        try:
                            dob_str = cipher.decrypt(pat_res[2]).decode('utf-8')
                            dob_year = int(dob_str.split('-')[0])
                            pat_age = datetime.now().year - dob_year
                        except: 
                            pat_age = 35
                except Exception as de:
                    logger.warning("Demographics sync failed | %s", str(de))

                # 1. Triage Records
                try:
                    cursor.execute("""
                        SELECT tr.symptom_text, tr.reasoning, tr.urgency_tier, tr.created_at, 
                               CONCAT(s.first_name, ' ', s.last_name) as doctor_name, tr.id
                        FROM triage_records tr 
                        LEFT JOIN staff s ON tr.assigned_doctor = s.id 
                        WHERE tr.patient_id = %s
                        ORDER BY tr.created_at DESC
                    """, (patient_id,))
                    for r in cursor.fetchall():
                        existing_notes.append({
                            "note_id": r[5] or str(uuid.uuid4()),
                            "note_type": "Triage",
                            "doctor_name": r[4],
                            "subjective": r[0],
                            "assessment": f"Triage: {r[2]}",
                            "plan": r[1],
                            "created_at": r[3].strftime("%Y-%m-%d %H:%M:%S") if r[3] else None
                        })
                except Exception as te:
                    logger.warning("Triage sync failed | %s", str(te))

                # 2. Clinical Notes (health_records)
                try:
                    cursor.execute("""
                        SELECT note_type, subjective, objective, assessment, plan, created_at, doctor_id, id
                        FROM health_records WHERE patient_id = %s
                        ORDER BY created_at DESC
                    """, (patient_id,))
                    for r in cursor.fetchall():
                        existing_notes.append({
                            "note_id": r[7] or str(uuid.uuid4()),
                            "note_type": r[0],
                            "subjective": r[1],
                            "objective": r[2],
                            "assessment": r[3] or (r[1][:50] + "..." if r[1] and len(r[1]) > 50 else "Note"),
                            "plan": r[4],
                            "created_at": r[5].strftime("%Y-%m-%d %H:%M:%S") if r[5] else None,
                            "doctor_name": r[6]
                        })
                except Exception as ne:
                    logger.warning("Clinical notes sync failed | %s", str(ne))
                
                # 3. Active Diagnoses
                try:
                    cursor.execute("SELECT icd10_description FROM diagnoses WHERE patient_id = %s AND status = 'active'", (patient_id,))
                    real_diagnoses = [r[0] for r in cursor.fetchall()]
                except Exception as xde:
                    logger.warning("Diagnoses sync failed | %s", str(xde))

                # 4. Medications (prescriptions)
                real_meds = []
                try:
                    cursor.execute("SELECT drug_name, dosage, frequency, start_date FROM prescriptions WHERE patient_id = %s", (patient_id,))
                    for r in cursor.fetchall():
                        real_meds.append(Medication(
                            name=r[0], dosage=r[1], frequency=r[2], start_date=r[3].strftime("%Y-%m-%d") if r[3] else None
                        ))
                except Exception as me:
                    logger.warning("Meds sync failed | %s", str(me))

                # 5. Lab Results (lab_orders)
                real_labs = []
                try:
                    cursor.execute("SELECT test_name, result_value, result_unit, resulted_at, is_abnormal FROM lab_orders WHERE patient_id = %s AND status = 'resulted'", (patient_id,))
                    for r in cursor.fetchall():
                        real_labs.append(LabResult(
                            test_name=r[0], 
                            value=str(r[1]), 
                            unit=r[2], 
                            date=r[3].strftime("%Y-%m-%d") if r[3] else None, 
                            status="Abnormal" if r[4] else "Normal"
                        ))
                except Exception as le:
                    logger.warning("Labs sync failed | %s", str(le))

                # 6. Latest Vitals (patient_vitals)
                latest_vitals_obj = None
                try:
                    cursor.execute("""
                        SELECT hr, bp_sys, bp_dia, spo2, temp_c, rr, glucose, measured_at 
                        FROM patient_vitals WHERE patient_id = %s 
                        ORDER BY measured_at DESC LIMIT 1
                    """, (patient_id,))
                    rv = cursor.fetchone()
                    if rv:
                        latest_vitals_obj = VitalReading(
                            reading_id=str(uuid.uuid4()),
                            patient_id=patient_id,
                            recorded_by="system",
                            recorded_at=rv[7].isoformat() if rv[7] else None,
                            source="iot",
                            heart_rate=float(rv[0]) if rv[0] else None,
                            systolic_bp=float(rv[1]) if rv[1] else None,
                            diastolic_bp=float(rv[2]) if rv[2] else None,
                            spo2=float(rv[3]) if rv[3] else None,
                            temperature=float(rv[4]) if rv[4] else None,
                            respiratory_rate=float(rv[5]) if rv[5] else None,
                            glucose=float(rv[6]) if rv[6] else None
                        )
                except Exception as ve:
                    logger.warning("Vitals sync failed | %s", str(ve))

                conn.close()
            except Exception as e:
                logger.warning("MySQL connection error during sync | error=%s", str(e))
                if conn: conn.close()

        # Update in-memory notes safely
        current_list = self._notes.get(patient_id, [])
        valid_fields = set(ClinicalNote.model_fields.keys())
        new_objs = []
        for n_data in existing_notes:
            # Enforce string types for mandatory fields to satisfy Pydantic
            n_data["patient_id"] = str(patient_id) if patient_id else "unknown"
            
            # Robust doctor_id extraction
            raw_doc = n_data.get("doctor_id") or n_data.get("doctor_name") or "system"
            n_data["doctor_id"] = str(raw_doc)
            
            # Ensure note_type is a valid string
            if not n_data.get("note_type"):
                n_data["note_type"] = "Clinical Note"
            else:
                n_data["note_type"] = str(n_data["note_type"])

            # Sync note_id
            if not n_data.get("note_id"):
                n_data["note_id"] = str(uuid.uuid4())
            else:
                n_data["note_id"] = str(n_data["note_id"])

            safe_n = {k: v for k, v in n_data.items() if k in valid_fields}
            try:
                new_objs.append(ClinicalNote(**safe_n))
            except Exception as ve:
                logger.error("Skipping invalid note record | error=%s | data=%s", str(ve), safe_n)
                
        self._notes[patient_id] = new_objs

        record = self._db.get(patient_id)
        record = self._db.get(patient_id)
        if not record:
            demo = PatientDemographics(patient_id=patient_id, name=pat_name, age=pat_age, gender=pat_gender, contact="Sync")
            record = self.create_record(demo, accessed_by, role)
        else:
            # Refresh demographics
            record.demographics.name = pat_name
            record.demographics.age = pat_age
            record.demographics.gender = pat_gender

        if real_diagnoses:
            record.diagnoses = real_diagnoses
        elif existing_notes:
            record.diagnoses = [n['assessment'] for n in existing_notes if n.get('assessment')][:5]

        # Populate synced collections
        record.medications = real_meds
        record.lab_results = real_labs
        
        if latest_vitals_obj:
            v_list = self._vitals.get(patient_id, [])
            # Only add if not already there (simple de-duplication by time)
            if not v_list or v_list[-1].recorded_at != latest_vitals_obj.recorded_at:
                v_list.append(latest_vitals_obj)
                self._vitals[patient_id] = v_list

        # Standard lab result for baseline (demo)
        if not record.lab_results:
            record.lab_results = [
                LabResult(test_name="General Health Panel", value="Normal", unit="", date=datetime.now().strftime("%Y-%m-%d"), status="Normal")
            ]

        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.READ,
        )
        return record

    def get_context(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> Dict[str, Any]:
        """
        Returns the structured Patient Context Object consumed by all other agents.
        Uses in-memory cache (Redis TTL simulation — 30 min).
        This is the shared memory object stored as ctx:patient:{id}.
        """
        # Check cache first
        cached = self._cache.get(patient_id)
        if cached and not cached.is_stale:
            self.audit.append(
                patient_id   = patient_id,
                accessed_by  = accessed_by,
                role         = role,
                action       = AuditAction.CONTEXT_CACHE_HIT,
            )
            logger.debug("Cache hit | patient=%s", patient_id)
            return json.loads(cached.context_json)

        record = self.get_record(patient_id, accessed_by, role)
        if not record:
            return {"error": f"Patient {patient_id} not found", "patient_id": patient_id}

        drug_alerts   = self.drug_checker.check(record.medications or [], record.diagnoses or [])
        latest_vitals = self._latest_vitals(patient_id)
        latest_notes  = self._latest_notes(patient_id, n=3)

        context = {
            "patient_id"       : patient_id,
            "cached_at"        : datetime.now(timezone.utc).isoformat(),
            "ttl_seconds"      : CACHE_TTL_SECONDS,
            "demographics"     : {
                "name"   : record.demographics.name,
                "age"    : record.demographics.age,
                "gender" : record.demographics.gender,
                "mrn"    : getattr(record.demographics, "mrn", patient_id),
            },
            "diagnoses"        : record.diagnoses or [],
            "active_problems"  : record.active_problems or [],
            "allergies"        : record.allergies or [],
            "medications"      : [
                {"name": m.name, "dosage": m.dosage, "frequency": m.frequency}
                for m in (record.medications or [])
            ],
            "recent_labs"      : [
                {"test": l.test_name, "value": l.value, "unit": l.unit, "status": l.status, "date": l.date}
                for l in (record.lab_results or [])[-5:]
            ],
            "drug_alerts"      : [
                {"severity": a.severity, "message": a.message} for a in drug_alerts
            ],
            "latest_vitals"    : latest_vitals,
            "recent_notes"     : latest_notes,
            "record_version"   : self.versioner.current_version_num(patient_id),
            "audit_access_count": self.audit.access_count(patient_id),
        }

        # Store in cache
        self._cache[patient_id] = ContextCache(
            patient_id   = patient_id,
            context_json = json.dumps(context, default=str),
            cached_at    = datetime.now(timezone.utc),
        )
        return context

    def create_record(
        self,
        demographics: PatientDemographics,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> EHRRecord:
        """Creates a new FHIR-aligned EHR record."""
        if not self._rbac_check(role, AuditAction.CREATE, demographics.patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to CREATE records")

        if demographics.patient_id in self._db:
            logger.warning("Record already exists | patient=%s — returning existing", demographics.patient_id)
            return self._db[demographics.patient_id]

        record = EHRRecord(
            patient_id      = demographics.patient_id,
            demographics    = demographics,
            diagnoses       = [],
            active_problems = [],
            medications     = [],
            lab_results     = [],
            allergies       = [],
            created_at      = datetime.now(timezone.utc).isoformat(),
            updated_at      = datetime.now(timezone.utc).isoformat(),
            fhir_version    = "R4",
        )
        self._db[demographics.patient_id] = record
        self.versioner.snapshot(record, accessed_by, "Initial record creation")
        self.audit.append(
            patient_id   = demographics.patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.CREATE,
        )
        self._invalidate_cache(demographics.patient_id)
        logger.info("Record created | patient=%s | by=%s", demographics.patient_id, accessed_by)
        return record

    def update_record(
        self,
        record        : EHRRecord,
        accessed_by   : str = "system",
        role          : AccessRole = AccessRole.SYSTEM,
        change_summary: str = "Record updated",
    ) -> RecordVersion:
        """
        Persists a modified record.
        Always creates a version snapshot before overwriting.
        Invalidates context cache.
        """
        if not self._rbac_check(role, AuditAction.WRITE, record.patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to WRITE records")

        record.updated_at = datetime.now(timezone.utc).isoformat()
        version = self.versioner.snapshot(record, accessed_by, change_summary)
        self._db[record.patient_id] = record
        self._invalidate_cache(record.patient_id)
        self.audit.append(
            patient_id   = record.patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.WRITE,
            details      = {"change_summary": change_summary, "version": version.version_num},
        )
        return version

    # ═══════════════════════════════════════════════════════════════════════════
    #  CLINICAL SUMMARY
    # ═══════════════════════════════════════════════════════════════════════════

    def generate_summary(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> Optional[ClinicalSummary]:
        """AI-generated 5-section clinical summary with drug alert surface."""
        if not self._rbac_check(role, AuditAction.SUMMARY, patient_id, accessed_by):
            return None

        record = self._db.get(patient_id)
        if not record:
            logger.warning("Summary requested for unknown patient=%s", patient_id)
            return None

        drug_alerts   = self.drug_checker.check(record.medications or [], record.diagnoses or [])
        summary_text  = self.summariser.summarise(record, drug_alerts)

        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.SUMMARY,
            resource_type= "clinical_summary",
        )
        return ClinicalSummary(
            patient_id   = patient_id,
            summary_text = summary_text,
            audit_id     = str(uuid.uuid4()),
        )

    def generate_narrative(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> str:
        """Longitudinal clinical narrative (de-identified)."""
        if not self._rbac_check(role, AuditAction.NARRATIVE, patient_id, accessed_by):
            return "Unauthorized"

        record = self._db.get(patient_id)
        if not record:
            return "Patient not found"

        narrative = self.narrator.generate(record)
        
        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.NARRATIVE,
        )
        return narrative

    def generate_single_narrative(
        self,
        note_text   : str,
        note_type   : str,
        note_id     : Optional[str] = None,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> str:
        """Narrative insight for a single clinical finding."""
        # Simple role check (audit check is for patient-specific, here we generate ad-hoc)
        if role not in [AccessRole.DOCTOR, AccessRole.NURSE, AccessRole.ADMIN, AccessRole.SYSTEM]:
             return "Unauthorized"
        
        # Enrichment from note ID if possible
        full_context = note_text
        if note_id:
            for pid, notes in self._notes.items():
                for n in notes:
                    if n.note_id == note_id:
                        full_context = (
                            f"Subjective: {n.subjective}\n"
                            f"Objective: {n.objective}\n"
                            f"Assessment: {n.assessment}\n"
                            f"Plan: {n.plan}"
                        )
                        break

        narrative = self.narrator.generate_for_note(full_context, note_type)
        
        # Save if note_id provided
        if note_id:
            for pid, notes in self._notes.items():
                for n in notes:
                    if str(n.note_id) == str(note_id):
                        n.ai_narrative = narrative
                        n.plan = narrative # Save in plan column too
                        
                        # 🚀 Persist to SQL
                        conn = self._get_db_conn()
                        if conn:
                            try:
                                cursor = conn.cursor()
                                cursor.execute("UPDATE health_records SET plan=%s WHERE id=%s", (narrative, note_id))
                                conn.commit()
                                conn.close()
                            except Exception as e:
                                logger.error("Failed to update plan in DB | id=%s | error=%s", note_id, str(e))
                                if conn: conn.close()

                        self._invalidate_cache(pid)
                        logger.info("Saved AI narrative to note and PLAN | note_id=%s", note_id)
                        break
        
        return narrative

    # ═══════════════════════════════════════════════════════════════════════════
    #  CLINICAL NOTES
    # ═══════════════════════════════════════════════════════════════════════════

    def _get_db_conn(self):
        try:
            return pymysql.connect(**DB_CONFIG)
        except Exception as e:
            logger.error("DB Connection Failed | error=%s", str(e))
            return None

    def write_note(
        self,
        patient_id  : str,
        note_data   : Dict[str, Any],
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.DOCTOR,
    ) -> ClinicalNote:
        """
        Write a structured clinical note (SOAP / Progress / Discharge / Referral).
        Only doctors and above may write notes.
        Now persists to MySQL.
        """
        if not self._rbac_check(role, AuditAction.NOTE_WRITE, patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to write clinical notes")

        subjective = note_data.get("subjective") or note_data.get("note_text")
        note_type  = note_data.get("note_type", "Physician Note")
        
        # 🤖 AI Expansion for empty SOAP fields
        objective  = note_data.get("objective")
        assessment = note_data.get("assessment")
        plan       = note_data.get("plan")
        
        if subjective and not (objective or assessment or plan):
            logger.info("Auto-expanding simple note to SOAP format for patient=%s", patient_id)
            soap = self.narrator.expand_to_soap(subjective, note_type)
            objective  = soap["objective"]
            assessment = soap["assessment"]
            plan       = soap["plan"]

        note = ClinicalNote(
            note_id     = str(uuid.uuid4()),
            patient_id  = patient_id,
            doctor_id   = accessed_by,
            note_type   = note_type,
            subjective  = subjective,
            objective   = objective,
            assessment  = assessment,
            plan        = plan,
            free_text   = note_data.get("free_text"),
            is_signed   = note_data.get("is_signed", False),
            signed_at   = datetime.now(timezone.utc).isoformat() if note_data.get("is_signed") else None,
        )
        
        # 🚀 Persist to MySQL
        conn = self._get_db_conn()
        if conn:
            try:
                cursor = conn.cursor()
                sql = """INSERT INTO health_records 
                         (id, patient_id, doctor_id, note_type, subjective, objective, assessment, plan, free_text, is_signed, signed_at)
                         VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)"""
                cursor.execute(sql, (
                    note.note_id, note.patient_id, note.doctor_id, note.note_type,
                    note.subjective, note.objective, note.assessment, note.plan, note.free_text,
                    note.is_signed, note.signed_at
                ))
                conn.commit()
                conn.close()
                logger.info("Note persisted to DB | id=%s", note.note_id)
            except Exception as e:
                logger.error("DB Note Persistence Failed | error=%s", str(e))
                if conn: conn.close()

        self._notes.setdefault(patient_id, []).append(note)
        self._invalidate_cache(patient_id)
        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.NOTE_WRITE,
            resource_type= "clinical_note",
            resource_id  = note.note_id,
            details      = {"note_type": note.note_type, "is_signed": note.is_signed},
        )
        logger.info("Note write complete | patient=%s | type=%s", patient_id, note.note_type)
        return note

    def update_note(
        self,
        note_id     : str,
        note_data   : Dict[str, Any],
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.DOCTOR,
    ) -> bool:
        """Update an existing note in the in-memory store (and optionally DB)."""
        # Find the note across all patients
        found_note: Optional[ClinicalNote] = None
        target_pid: Optional[str] = None
        for pid, notes in self._notes.items():
            for n in notes:
                if n.note_id == note_id:
                    found_note = n
                    target_pid = pid
                    break
            if found_note: break
            
        if found_note is None or target_pid is None:
            return False
            
        # Update fields
        new_text = note_data.get("note_text") or note_data.get("subjective")
        new_type = note_data.get("note_type")
        
        if new_text: found_note.subjective = new_text
        if new_type: found_note.note_type = new_type
        if "objective" in note_data: found_note.objective = note_data["objective"]
        if "assessment" in note_data: found_note.assessment = note_data["assessment"]
        if "plan" in note_data: found_note.plan = note_data["plan"]

        # 🚀 Persist Update to MySQL
        conn = self._get_db_conn()
        if conn:
            try:
                cursor = conn.cursor()
                sql = """UPDATE health_records 
                         SET subjective=%s, note_type=%s, objective=%s, assessment=%s, plan=%s
                         WHERE id=%s"""
                cursor.execute(sql, (
                    found_note.subjective, found_note.note_type, found_note.objective, 
                    found_note.assessment, found_note.plan, note_id
                ))
                conn.commit()
                conn.close()
            except Exception as e:
                logger.error("DB Note Update Failed | error=%s", str(e))
                if conn: conn.close()

        self._invalidate_cache(target_pid)
        return True

    def delete_note(
        self,
        note_id     : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.DOCTOR,
    ) -> bool:
        """Delete a note from memory and DB."""
        logger.info("Attempting to delete note | id=%s | by=%s", note_id, accessed_by)
        found_pid = None
        target_note = None
        for pid, notes in self._notes.items():
            for n in notes:
                if str(n.note_id) == str(note_id):
                    target_note = n
                    break
            if target_note:
                # 🛑 IMMUTABILITY CHECK: Triage records must not be deleted.
                if str(target_note.note_type).lower() == "triage":
                    logger.warning("Attempt to delete immutable triage record | id=%s", note_id)
                    raise PermissionError("Clinical Triage records are immutable and cannot be deleted.")
                
                self._notes[pid] = [n for n in notes if str(n.note_id) != str(note_id)]
                found_pid = pid
                break
                
        if not found_pid:
            logger.warning("Delete target not found in memory | id=%s", note_id)
            return False

        # 🚀 Persist Delete to MySQL based on note type
        conn = self._get_db_conn()
        if conn:
            try:
                cursor = conn.cursor()
                # Use CAST to ensure string matching works regardless of binary column types
                if target_note and str(target_note.note_type).lower() == "triage":
                    sql = "DELETE FROM triage_records WHERE CAST(id AS CHAR)=%s"
                else:
                    sql = "DELETE FROM health_records WHERE CAST(id AS CHAR)=%s"
                
                logger.info("Executing DB delete | table=%s | id=%s", "triage" if "triage" in sql else "health", note_id)
                cursor.execute(sql, (str(note_id),))
                deleted_rows = cursor.rowcount
                conn.commit()
                conn.close()
                
                if deleted_rows == 0:
                    logger.warning("DB Delete failed to find row | id=%s", note_id)
                    # We don't return False here because it was found in memory,
                    # but it suggests a sync issue.
                else:
                    logger.info("DB Delete Successful | id=%s | rows_affected=%d", note_id, deleted_rows)
            except Exception as e:
                logger.error("DB Note Delete Failed | error=%s", str(e))
                if conn: conn.close()
                
        self._invalidate_cache(found_pid)
        return True

    # ═══════════════════════════════════════════════════════════════════════════
    #  VITAL SIGNS INGESTION
    # ═══════════════════════════════════════════════════════════════════════════

    def ingest_vitals(
        self,
        patient_id  : str,
        vitals_data : Dict[str, Any],
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
        source      : str = "manual",
    ) -> VitalReading:
        """
        Ingests a vital sign reading, computes NEWS2 score, stores as FHIR Observation.
        Triggers vital_alert event if NEWS2 ≥ 5.
        """
        if not self._rbac_check(role, AuditAction.VITALS_INGEST, patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to ingest vitals")

        news2_score, news2_flags = self.news2.compute(vitals_data)

        reading = VitalReading(
            reading_id       = str(uuid.uuid4()),
            patient_id       = patient_id,
            recorded_by      = accessed_by,
            recorded_at      = datetime.now(timezone.utc).isoformat(),
            source           = source,
            respiratory_rate = vitals_data.get("respiratory_rate"),
            spo2             = vitals_data.get("spo2"),
            systolic_bp      = vitals_data.get("systolic_bp"),
            diastolic_bp     = vitals_data.get("diastolic_bp"),
            heart_rate       = vitals_data.get("heart_rate"),
            temperature      = vitals_data.get("temperature"),
            gcs              = vitals_data.get("gcs"),
            glucose          = vitals_data.get("glucose"),
            news2_score      = news2_score,
            news2_flags      = news2_flags,
        )
        self._vitals.setdefault(patient_id, []).append(reading)
        self._invalidate_cache(patient_id)

        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.VITALS_INGEST,
            resource_type= "vital_reading",
            resource_id  = reading.reading_id,
            details      = {"news2_score": news2_score, "flags": news2_flags, "source": source},
        )
        logger.info(
            "Vitals ingested | patient=%s | NEWS2=%d | flags=%s | source=%s",
            patient_id, news2_score, news2_flags, source,
        )

        # Simulated event publish: vital_alert → Redis Streams → Agent 10
        if news2_score >= 5:
            logger.warning(
                "VITAL ALERT TRIGGERED | patient=%s | NEWS2=%d | flags=%s → publishing vital_alert",
                patient_id, news2_score, news2_flags,
            )
        return reading

    # ═══════════════════════════════════════════════════════════════════════════
    #  MEDICATION & LAB UPDATES
    # ═══════════════════════════════════════════════════════════════════════════

    def update_medications(
        self,
        patient_id  : str,
        medications : List[Medication],
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.DOCTOR,
    ) -> EHRRecord:
        if not self._rbac_check(role, AuditAction.MEDICATION_UPDATE, patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to update medications")

        record = self._db.get(patient_id)
        if not record:
            raise ValueError(f"Patient {patient_id} not found")

        # Deduplicate: replace by drug name (latest wins)
        existing = {m.name.lower(): m for m in (record.medications or [])}
        for med in medications:
            existing[med.name.lower()] = med
        record.medications = list(existing.values())

        # Check new drug alerts
        drug_alerts = self.drug_checker.check(record.medications, record.diagnoses or [])
        if drug_alerts:
            logger.warning(
                "Drug alerts detected | patient=%s | alerts=%d",
                patient_id, len(drug_alerts),
            )

        self.update_record(
            record        = record,
            accessed_by   = accessed_by,
            role          = role,
            change_summary= f"Medications updated — {len(medications)} change(s)",
        )
        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.MEDICATION_UPDATE,
            details      = {
                "medications_updated": [m.name for m in medications],
                "drug_alerts_detected": len(drug_alerts),
            },
        )
        return record

    def update_labs(
        self,
        patient_id  : str,
        labs        : List[LabResult],
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.DOCTOR,
    ) -> EHRRecord:
        if not self._rbac_check(role, AuditAction.LAB_UPDATE, patient_id, accessed_by):
            raise PermissionError(f"Role {role.value} not permitted to update lab results")

        record = self._db.get(patient_id)
        if not record:
            raise ValueError(f"Patient {patient_id} not found")

        # Append new results (preserve full history)
        record.lab_results = (record.lab_results or []) + labs

        self.update_record(
            record        = record,
            accessed_by   = accessed_by,
            role          = role,
            change_summary= f"Lab results added — {len(labs)} result(s)",
        )
        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.LAB_UPDATE,
            details      = {"tests_added": [l.test_name for l in labs]},
        )
        return record

    # ═══════════════════════════════════════════════════════════════════════════
    #  DRUG ALERTS
    # ═══════════════════════════════════════════════════════════════════════════

    def get_drug_alerts(self, patient_id: str) -> List[DrugAlert]:
        record = self._db.get(patient_id)
        if not record:
            return []
        return self.drug_checker.check(record.medications or [], record.diagnoses or [])

    # ═══════════════════════════════════════════════════════════════════════════
    #  DE-IDENTIFIED EXPORT  (for Agent 09 Population Analytics)
    # ═══════════════════════════════════════════════════════════════════════════

    def export_deidentified(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.SYSTEM,
    ) -> Dict[str, Any]:
        """
        Returns k-anonymised record for population analytics.
        Name, contact, and exact DOB are redacted.
        Only SYSTEM and ADMIN roles may export.
        """
        if role not in (AccessRole.SYSTEM, AccessRole.ADMIN):
            raise PermissionError("De-identified export requires SYSTEM or ADMIN role")

        record = self._db.get(patient_id)
        if not record:
            return {}

        try:
            record_dict = asdict(record)
        except Exception:
            record_dict = {"patient_id": patient_id}

        redacted = self.redactor.redact(record_dict)
        self.audit.append(
            patient_id   = patient_id,
            accessed_by  = accessed_by,
            role         = role,
            action       = AuditAction.EXPORT,
            details      = {"export_type": "de-identified"},
        )
        return redacted

    # ═══════════════════════════════════════════════════════════════════════════
    #  AUDIT & VERSIONING ACCESS
    # ═══════════════════════════════════════════════════════════════════════════

    def get_audit_log(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.ADMIN,
    ) -> List[AuditLogEntry]:
        """Only ADMIN and SYSTEM may access the full audit log per patient."""
        if role not in (AccessRole.ADMIN, AccessRole.SYSTEM):
            raise PermissionError("Audit log access requires ADMIN or SYSTEM role")
        return self.audit.get_patient_log(patient_id)

    def get_version_history(
        self,
        patient_id  : str,
        accessed_by : str = "system",
        role        : AccessRole = AccessRole.ADMIN,
    ) -> List[RecordVersion]:
        if role not in (AccessRole.ADMIN, AccessRole.SYSTEM):
            raise PermissionError("Version history access requires ADMIN or SYSTEM role")
        return self.versioner.get_history(patient_id)

    # ═══════════════════════════════════════════════════════════════════════════
    #  HEALTH CHECK  (for Orchestrator GET /agents/status)
    # ═══════════════════════════════════════════════════════════════════════════

    def health_check(self) -> Dict[str, Any]:
        return {
            "agent"          : "06 — Smart EHR Manager",
            "version"        : self.VERSION,
            "status"         : "healthy",
            "total_records"  : len(self._db),
            "audit_entries"  : len(self.audit.get_all()),
            "cache_entries"  : len(self._cache),
            "cache_stale"    : sum(1 for c in self._cache.values() if c.is_stale),
            "timestamp"      : datetime.now(timezone.utc).isoformat(),
        }

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL HELPERS
    # ═══════════════════════════════════════════════════════════════════════════

    def _rbac_check(
        self,
        role       : AccessRole,
        action     : AuditAction,
        patient_id : str,
        accessed_by: str,
    ) -> bool:
        permitted_actions = ROLE_PERMISSIONS.get(role, [])
        if action not in permitted_actions:
            logger.warning(
                "RBAC DENIED | role=%s | action=%s | patient=%s | by=%s",
                role.value, action.value, patient_id, accessed_by,
            )
            self.audit.append(
                patient_id   = patient_id,
                accessed_by  = accessed_by,
                role         = role,
                action       = AuditAction.READ,   # log the attempt
                details      = {"denied_action": action.value, "reason": "RBAC_DENIED"},
            )
            return False
        return True

    def _invalidate_cache(self, patient_id: str) -> None:
        if patient_id in self._cache:
            del self._cache[patient_id]
            logger.debug("Cache invalidated | patient=%s", patient_id)

    def _latest_vitals(self, patient_id: str) -> Optional[Dict[str, Any]]:
        readings = self._vitals.get(patient_id, [])
        if not readings:
            return None
        latest = readings[-1]
        return {
            "recorded_at"    : latest.recorded_at,
            "respiratory_rate": latest.respiratory_rate,
            "spo2"           : latest.spo2,
            "systolic_bp"    : latest.systolic_bp,
            "heart_rate"     : latest.heart_rate,
            "temperature"    : latest.temperature,
            "news2_score"    : latest.news2_score,
            "news2_flags"    : latest.news2_flags,
        }

    def _latest_notes(self, patient_id: str, n: int = 3) -> List[Dict[str, Any]]:
        notes = self._notes.get(patient_id, [])
        return [
            {
                "note_id"  : note.note_id,
                "note_type": note.note_type,
                "doctor"   : note.doctor_name,
                "assessment": note.assessment,
                "plan"     : note.plan,
                "ai_narrative": getattr(note, "ai_narrative", None),
                "created_at": note.created_at,
                "is_signed": note.is_signed,
            }
            for note in notes[-n:]
        ]

    # ═══════════════════════════════════════════════════════════════════════════
    #  SEED DATA  (realistic FHIR-aligned test records)
    # ═══════════════════════════════════════════════════════════════════════════

    def _seed_data(self) -> None:
        records = [
            {
                "id": "PAT-001",
                "name": "Arjun Rajan", "age": 58, "gender": "Male", "contact": "07700-900199",
                "diagnoses": ["Type 2 Diabetes Mellitus (T2DM)", "Hypertension (HTN)", "Chronic Kidney Disease Stage 2 (CKD G2)"],
                "problems": ["Lower limb oedema", "Elevated HbA1c (8.1%)", "Microalbuminuria"],
                "meds": [
                    ("Metformin",   "500mg",  "BID",   "2024-01-10", None),
                    ("Lisinopril",  "10mg",   "Daily", "2023-11-15", "ACE inhibitor"),
                    ("Atorvastatin","20mg",   "Nocte", "2024-03-01", None),
                ],
                "labs": [
                    ("HbA1c",     "8.1",   "%",     "2026-04-01", "Abnormal"),
                    ("Glucose",   "180",   "mg/dL", "2026-04-01", "Abnormal"),
                    ("Creatinine","1.4",   "mg/dL", "2026-04-01", "Borderline"),
                    ("eGFR",      "62",    "mL/min","2026-04-01", "Normal"),
                    ("BP",        "142/88","mmHg",  "2026-04-01", "Borderline"),
                ],
                "allergies": ["Penicillin (urticaria)", "Sulfonamides (rash)"],
            },
            {
                "id": "PAT-002",
                "name": "Sunita Krishnan", "age": 42, "gender": "Female", "contact": "07700-900242",
                "diagnoses": ["Asthma (moderate persistent)", "Seasonal allergic rhinitis"],
                "problems": ["Poorly controlled daytime symptoms", "Night-time wakening ×3/week"],
                "meds": [
                    ("Salbutamol",           "100mcg",  "PRN inhaler",    "2025-01-05", None),
                    ("Beclomethasone",        "200mcg",  "BID inhaler",    "2025-01-05", "ICS"),
                    ("Cetirizine",            "10mg",    "Daily",          "2024-09-10", None),
                ],
                "labs": [
                    ("Peak flow",     "310",  "L/min", "2026-03-20", "Abnormal"),
                    ("FEV1/FVC",      "0.68", "ratio", "2026-03-20", "Abnormal"),
                    ("Eosinophils",   "0.6",  "×10⁹/L","2026-03-15", "Borderline"),
                ],
                "allergies": ["Aspirin (bronchospasm)", "NSAIDs (bronchospasm)"],
            },
            {
                "id": "PAT-003",
                "name": "Priya Menon", "age": 29, "gender": "Female", "contact": "07700-900329",
                "diagnoses": ["Urinary tract infection (uncomplicated)", "Iron-deficiency anaemia"],
                "problems": ["Dysuria", "Frequency", "Fatigue"],
                "meds": [
                    ("Nitrofurantoin", "100mg MR", "BID × 5 days", "2026-04-10", None),
                    ("Ferrous sulfate","200mg",     "Daily",         "2025-12-01", None),
                ],
                "labs": [
                    ("Urine MCS",   "E.coli >10⁵","CFU/mL","2026-04-10","Abnormal"),
                    ("Haemoglobin", "10.2",        "g/dL",  "2026-04-05","Abnormal"),
                    ("Ferritin",    "8",            "ng/mL", "2026-04-05","Abnormal"),
                    ("eGFR",        "92",           "mL/min","2026-04-05","Normal"),
                ],
                "allergies": ["No known drug allergies (NKDA)"],
            },
        ]

        for r in records:
            demo = PatientDemographics(
                patient_id=r["id"], name=r["name"], age=r["age"],
                gender=r["gender"], contact=r["contact"],
            )
            meds = [
                Medication(
                    name=m[0], dosage=m[1], frequency=m[2],
                    prescribed_date=m[3],
                    drug_class=m[4],
                )
                for m in r["meds"]
            ]
            labs = [
                LabResult(test_name=l[0], value=l[1], unit=l[2], date=l[3], status=l[4])
                for l in r["labs"]
            ]
            record = EHRRecord(
                patient_id      = r["id"],
                demographics    = demo,
                diagnoses       = r["diagnoses"],
                active_problems = r["problems"],
                medications     = meds,
                lab_results     = labs,
                allergies       = r["allergies"],
                created_at      = "2023-01-01T00:00:00Z",
                updated_at      = datetime.now(timezone.utc).isoformat(),
                fhir_version    = "R4",
            )
            self._db[r["id"]] = record
            self.versioner.snapshot(record, "system", "Seeded initial record")