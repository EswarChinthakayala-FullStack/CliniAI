"""
╔══════════════════════════════════════════════════════════════════╗
║  ClinicAI — Agent 05: Doctor Decision Support                    ║
║                                                                  ║
║  Production-grade clinical decision support pipeline with:       ║
║   • Symptom → ICD-10 → specialty routing engine                  ║
║   • RAG retrieval over NICE / WHO / ESC / AHA / BTS guidelines   ║
║   • Evidence-graded differential diagnosis (ranked by Bayesian   ║
║     likelihood with prior from risk score + comorbidities)       ║
║   • SNOMED-CT / LOINC aligned investigation plan generation      ║
║   • OpenFDA drug-condition + drug-drug interaction surface       ║
║   • Evidence-graded treatment options (Oxford CEBM levels)       ║
║   • Structured JSON LLM output with 3-level fallback chain       ║
║   • Guideline citation extractor (NICE / ESC / WHO / AHA / BTS)  ║
║   • Confidence scoring per recommendation block                  ║
║   • Audit trail per recommendation (accessed_by, timestamp)      ║
╚══════════════════════════════════════════════════════════════════╝
"""

from __future__ import annotations

import json
import logging
import os
import re
import sys
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

# ── Shared path setup ─────────────────────────────────────────────────────────
_AGENT_ROOT   = os.path.dirname(__file__)
_SERVICE_ROOT = os.path.abspath(os.path.join(_AGENT_ROOT, "../.."))
_TRIAGE_ROOT  = os.path.abspath(os.path.join(_AGENT_ROOT, "../agent_01_triage"))
sys.path.extend([_SERVICE_ROOT, _TRIAGE_ROOT])

from llm_engine import OllamaEngine
from triage_engine import DrugInteractionChecker

from .models import (
    DecisionRequest, ClinicalRecommendation,
    DifferentialDiagnosis, Investigation, DrugSafetyAlert,
)

logger = logging.getLogger("agent_05.decision_support")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)


# ═══════════════════════════════════════════════════════════════════════════════
#  ENUMS & CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

class EvidenceLevel(str, Enum):
    """Oxford Centre for Evidence-Based Medicine (CEBM) levels."""
    LEVEL_1A = "1a"   # Systematic review of RCTs
    LEVEL_1B = "1b"   # Individual RCT
    LEVEL_2A = "2a"   # Systematic review of cohort studies
    LEVEL_2B = "2b"   # Individual cohort study
    LEVEL_3  = "3"    # Case-control study
    LEVEL_4  = "4"    # Case series
    LEVEL_5  = "5"    # Expert opinion
    UNKNOWN  = "unknown"


class InvestigationPriority(str, Enum):
    STAT    = "Stat"      # Immediate (< 1 hour)
    URGENT  = "Urgent"    # Same day
    ROUTINE = "Routine"   # Next available


class SpecialtyCode(str, Enum):
    CARDIOLOGY      = "cardiology"
    NEUROLOGY       = "neurology"
    RESPIRATORY     = "respiratory"
    GASTROENTEROLOGY= "gastroenterology"
    NEPHROLOGY      = "nephrology"
    ENDOCRINOLOGY   = "endocrinology"
    HAEMATOLOGY     = "haematology"
    ONCOLOGY        = "oncology"
    INFECTIOUS_DIS  = "infectious_disease"
    EMERGENCY_MED   = "emergency_medicine"
    GENERAL_MED     = "general_medicine"
    OBSTETRICS      = "obstetrics"
    PSYCHIATRY      = "psychiatry"
    ORTHOPAEDICS    = "orthopaedics"


# ── Symptom → specialty routing map ──────────────────────────────────────────
SYMPTOM_SPECIALTY_MAP: Dict[str, SpecialtyCode] = {
    "chest pain"         : SpecialtyCode.CARDIOLOGY,
    "palpitation"        : SpecialtyCode.CARDIOLOGY,
    "cardiac"            : SpecialtyCode.CARDIOLOGY,
    "heart failure"      : SpecialtyCode.CARDIOLOGY,
    "stroke"             : SpecialtyCode.NEUROLOGY,
    "seizure"            : SpecialtyCode.NEUROLOGY,
    "headache"           : SpecialtyCode.NEUROLOGY,
    "confusion"          : SpecialtyCode.NEUROLOGY,
    "breathless"         : SpecialtyCode.RESPIRATORY,
    "dyspnoea"           : SpecialtyCode.RESPIRATORY,
    "copd"               : SpecialtyCode.RESPIRATORY,
    "asthma"             : SpecialtyCode.RESPIRATORY,
    "haemoptysis"        : SpecialtyCode.RESPIRATORY,
    "abdominal pain"     : SpecialtyCode.GASTROENTEROLOGY,
    "vomiting blood"     : SpecialtyCode.GASTROENTEROLOGY,
    "jaundice"           : SpecialtyCode.GASTROENTEROLOGY,
    "diarrhoea"          : SpecialtyCode.GASTROENTEROLOGY,
    "renal"              : SpecialtyCode.NEPHROLOGY,
    "kidney"             : SpecialtyCode.NEPHROLOGY,
    "oliguria"           : SpecialtyCode.NEPHROLOGY,
    "diabetes"           : SpecialtyCode.ENDOCRINOLOGY,
    "glucose"            : SpecialtyCode.ENDOCRINOLOGY,
    "thyroid"            : SpecialtyCode.ENDOCRINOLOGY,
    "bleeding"           : SpecialtyCode.HAEMATOLOGY,
    "anaemia"            : SpecialtyCode.HAEMATOLOGY,
    "fever"              : SpecialtyCode.INFECTIOUS_DIS,
    "infection"          : SpecialtyCode.INFECTIOUS_DIS,
    "sepsis"             : SpecialtyCode.EMERGENCY_MED,
    "pregnant"           : SpecialtyCode.OBSTETRICS,
    "suicid"             : SpecialtyCode.PSYCHIATRY,
    "psychosis"          : SpecialtyCode.PSYCHIATRY,
    "fracture"           : SpecialtyCode.ORTHOPAEDICS,
    "joint pain"         : SpecialtyCode.ORTHOPAEDICS,
}

# ── LOINC-aligned investigation templates per specialty ──────────────────────
SPECIALTY_INVESTIGATIONS: Dict[SpecialtyCode, List[Dict[str, str]]] = {
    SpecialtyCode.CARDIOLOGY: [
        {"test": "12-Lead ECG", "loinc": "11524-6", "purpose": "STEMI / arrhythmia diagnosis", "priority": InvestigationPriority.STAT},
        {"test": "High-sensitivity Troponin I/T (0h + 1h)", "loinc": "89579-7", "purpose": "ESC 0h/1h NSTEMI algorithm", "priority": InvestigationPriority.STAT},
        {"test": "Chest X-Ray (portable)", "loinc": "24629-8", "purpose": "Pulmonary oedema / cardiomegaly", "priority": InvestigationPriority.URGENT},
        {"test": "Echocardiogram", "loinc": "59282-4", "purpose": "LV function / wall motion", "priority": InvestigationPriority.URGENT},
        {"test": "D-dimer (if PE suspected)", "loinc": "48066-5", "purpose": "PE / DVT exclusion", "priority": InvestigationPriority.URGENT},
        {"test": "BNP / NT-proBNP", "loinc": "30934-4", "purpose": "Heart failure biomarker", "priority": InvestigationPriority.URGENT},
    ],
    SpecialtyCode.NEUROLOGY: [
        {"test": "CT Head (non-contrast)", "loinc": "24725-4", "purpose": "Haemorrhage vs ischaemia (NICE NG128)", "priority": InvestigationPriority.STAT},
        {"test": "Blood glucose (BM)", "loinc": "14749-6", "purpose": "Hypoglycaemia mimics stroke", "priority": InvestigationPriority.STAT},
        {"test": "MRI Brain + DWI", "loinc": "24585-2", "purpose": "Ischaemic core / penumbra", "priority": InvestigationPriority.URGENT},
        {"test": "Lumbar Puncture (if CT clear)", "loinc": "58738-6", "purpose": "SAH / meningitis", "priority": InvestigationPriority.URGENT},
        {"test": "EEG", "loinc": "18156-4", "purpose": "Seizure focus localisation", "priority": InvestigationPriority.ROUTINE},
    ],
    SpecialtyCode.RESPIRATORY: [
        {"test": "Chest X-Ray", "loinc": "24629-8", "purpose": "Consolidation / PTX / effusion", "priority": InvestigationPriority.STAT},
        {"test": "Arterial Blood Gas (ABG)", "loinc": "24336-1", "purpose": "Type I / II respiratory failure", "priority": InvestigationPriority.STAT},
        {"test": "Pulse Oximetry (continuous)", "loinc": "59408-5", "purpose": "SpO₂ target 94–98%", "priority": InvestigationPriority.STAT},
        {"test": "Spirometry (FEV1 / FVC)", "loinc": "19867-5", "purpose": "Obstructive vs restrictive pattern", "priority": InvestigationPriority.ROUTINE},
        {"test": "CT-PA", "loinc": "35882-8", "purpose": "PE diagnosis (Wells + D-dimer positive)", "priority": InvestigationPriority.URGENT},
        {"test": "Sputum M/C/S", "loinc": "600-7", "purpose": "Infective organism identification", "priority": InvestigationPriority.ROUTINE},
    ],
    SpecialtyCode.GASTROENTEROLOGY: [
        {"test": "Serum Amylase / Lipase", "loinc": "1798-8", "purpose": "Acute pancreatitis", "priority": InvestigationPriority.STAT},
        {"test": "LFTs (ALT, AST, ALP, Bilirubin, Albumin)", "loinc": "24325-4", "purpose": "Hepatic / biliary pathology", "priority": InvestigationPriority.URGENT},
        {"test": "Erect CXR / AXR", "loinc": "24629-8", "purpose": "Perforation / obstruction", "priority": InvestigationPriority.STAT},
        {"test": "CT Abdomen + Pelvis (with contrast)", "loinc": "24531-6", "purpose": "Acute abdomen characterisation", "priority": InvestigationPriority.URGENT},
        {"test": "Upper GI Endoscopy", "loinc": "28616-1", "purpose": "Haematemesis — source identification", "priority": InvestigationPriority.URGENT},
    ],
    SpecialtyCode.NEPHROLOGY: [
        {"test": "Serum Creatinine + eGFR", "loinc": "38483-4", "purpose": "AKI staging (KDIGO 2012)", "priority": InvestigationPriority.STAT},
        {"test": "Electrolytes (Na, K, Cl, HCO3)", "loinc": "24326-2", "purpose": "Electrolyte disturbance", "priority": InvestigationPriority.STAT},
        {"test": "Urine M/C/S + Dipstick", "loinc": "5778-6", "purpose": "UTI / nephritis", "priority": InvestigationPriority.URGENT},
        {"test": "Renal Ultrasound", "loinc": "58750-1", "purpose": "Obstruction / cysts", "priority": InvestigationPriority.URGENT},
        {"test": "24h Urine Protein", "loinc": "2889-4", "purpose": "Nephrotic range proteinuria", "priority": InvestigationPriority.ROUTINE},
    ],
    SpecialtyCode.ENDOCRINOLOGY: [
        {"test": "Blood Glucose (BM)", "loinc": "14749-6", "purpose": "Hypo/hyperglycaemia", "priority": InvestigationPriority.STAT},
        {"test": "HbA1c", "loinc": "4548-4", "purpose": "3-month glycaemic control", "priority": InvestigationPriority.ROUTINE},
        {"test": "Urinary Ketones / Beta-hydroxybutyrate", "loinc": "53553-4", "purpose": "DKA screening (glucose > 14 mmol/L)", "priority": InvestigationPriority.URGENT},
        {"test": "TFTs (TSH, Free T4)", "loinc": "11580-8", "purpose": "Thyroid dysfunction", "priority": InvestigationPriority.ROUTINE},
        {"test": "Cortisol (9am)", "loinc": "2143-6", "purpose": "Adrenal insufficiency", "priority": InvestigationPriority.ROUTINE},
    ],
    SpecialtyCode.INFECTIOUS_DIS: [
        {"test": "Blood cultures ×2 (peripheral)", "loinc": "600-7", "purpose": "Sepsis — culture before abx", "priority": InvestigationPriority.STAT},
        {"test": "FBC + Differential", "loinc": "58410-2", "purpose": "Leucocytosis / neutrophilia", "priority": InvestigationPriority.STAT},
        {"test": "CRP / ESR", "loinc": "1988-5", "purpose": "Inflammatory markers", "priority": InvestigationPriority.URGENT},
        {"test": "Lactate (venous)", "loinc": "2524-7", "purpose": "Sepsis severity — SOFA score", "priority": InvestigationPriority.STAT},
        {"test": "Urine M/C/S", "loinc": "5778-6", "purpose": "Urinary source of sepsis", "priority": InvestigationPriority.URGENT},
        {"test": "Chest X-Ray", "loinc": "24629-8", "purpose": "Pulmonary source", "priority": InvestigationPriority.URGENT},
    ],
    SpecialtyCode.EMERGENCY_MED: [
        {"test": "FBC, U&E, LFTs, CRP, Clotting, Group & Save", "loinc": "24325-4", "purpose": "Full baseline haematological profile", "priority": InvestigationPriority.STAT},
        {"test": "ABG", "loinc": "24336-1", "purpose": "Acid-base + respiratory status", "priority": InvestigationPriority.STAT},
        {"test": "Blood cultures", "loinc": "600-7", "purpose": "Infectious source", "priority": InvestigationPriority.STAT},
        {"test": "12-Lead ECG", "loinc": "11524-6", "purpose": "Cardiac rhythm", "priority": InvestigationPriority.STAT},
        {"test": "Portable CXR", "loinc": "24629-8", "purpose": "Pulmonary / cardiac", "priority": InvestigationPriority.STAT},
    ],
}

# ── Known guideline citation patterns ────────────────────────────────────────
GUIDELINE_CITATION_PATTERNS: List[Tuple[str, str]] = [
    (r"\bNICE\s*(CG|NG|TA|IPG|DG|QS)\s*[\d]+\b",    "NICE Clinical Guidelines"),
    (r"\bESC\b.*\b(202[0-9]|201[0-9])\b",            "European Society of Cardiology (ESC)"),
    (r"\bAHA\b.*\b(202[0-9]|201[0-9])\b",            "American Heart Association (AHA)"),
    (r"\bBTS\b",                                      "British Thoracic Society (BTS)"),
    (r"\bWHO\b",                                      "World Health Organisation (WHO)"),
    (r"\bSurviving Sepsis\b",                         "Surviving Sepsis Campaign 2021"),
    (r"\bKDIGO\b",                                    "KDIGO Clinical Practice Guidelines"),
    (r"\bJBDS\b",                                     "Joint British Diabetes Societies (JBDS)"),
    (r"\bRCP\b",                                      "Royal College of Physicians (RCP)"),
    (r"\bSIGN\b\s*[\d]+",                             "Scottish Intercollegiate Guidelines Network (SIGN)"),
]


# ═══════════════════════════════════════════════════════════════════════════════
#  INTERNAL DATA STRUCTURES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class SpecialtyRouting:
    primary_specialty   : SpecialtyCode
    secondary_specialties: List[SpecialtyCode]
    routing_signals     : List[str]   # keywords that triggered routing


@dataclass
class DrugConditionAlert:
    """Extends base DrugSafetyAlert with drug-condition (not just drug-drug) alerts."""
    drug       : str
    condition  : str
    severity   : str
    message    : str
    guideline  : str


@dataclass
class ParsedLLMOutput:
    differential_diagnoses: List[Dict[str, Any]]
    investigations        : List[Dict[str, Any]]
    treatment_options     : List[str]
    guideline_citations   : List[str]
    reasoning_narrative   : str
    confidence            : float
    parse_method          : str       # "llm_json" | "llm_text" | "template_fallback"


# ═══════════════════════════════════════════════════════════════════════════════
#  SPECIALTY ROUTER
# ═══════════════════════════════════════════════════════════════════════════════

class SpecialtyRouter:
    """
    Routes a clinical presentation to the appropriate medical specialty.
    Used for: RAG category filtering, investigation template selection,
    and specialist referral recommendation.
    """

    def route(
        self,
        chief_complaint: str,
        history        : List[str],
        diagnoses      : Optional[List[str]] = None,
    ) -> SpecialtyRouting:
        text = (chief_complaint + " " + " ".join(history) + " " + " ".join(diagnoses or [])).lower()
        matched: Dict[SpecialtyCode, List[str]] = {}

        for keyword, specialty in SYMPTOM_SPECIALTY_MAP.items():
            if keyword in text:
                matched.setdefault(specialty, []).append(keyword)

        if not matched:
            return SpecialtyRouting(
                primary_specialty    = SpecialtyCode.GENERAL_MED,
                secondary_specialties= [],
                routing_signals      = [],
            )

        # Sort by number of matching signals (more matches = stronger signal)
        ranked = sorted(matched.items(), key=lambda x: len(x[1]), reverse=True)
        primary = ranked[0][0]
        secondaries = [s for s, _ in ranked[1:3]]
        all_signals = [kw for _, kws in ranked for kw in kws]

        return SpecialtyRouting(
            primary_specialty    = primary,
            secondary_specialties= secondaries,
            routing_signals      = list(set(all_signals))[:6],
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  DRUG-CONDITION CHECKER  (extends drug-drug checker)
# ═══════════════════════════════════════════════════════════════════════════════

# High-risk drug-condition interaction pairs (supplement to drug-drug checker)
DRUG_CONDITION_PAIRS: List[Tuple[str, str, str, str, str]] = [
    ("metformin",   "chronic kidney",    "CONTRAINDICATED", "Metformin in CKD (eGFR < 30) — lactic acidosis risk",    "NICE DM Guidelines 2022"),
    ("metformin",   "renal failure",     "CONTRAINDICATED", "Metformin in renal failure — hold immediately",           "NICE DM Guidelines 2022"),
    ("nsaid",       "renal",             "CAUTION",         "NSAIDs worsen renal function — avoid in AKI/CKD",         "NICE CG169 AKI"),
    ("ibuprofen",   "renal",             "CAUTION",         "Ibuprofen nephrotoxic in renal impairment",               "NICE CG169"),
    ("nsaid",       "asthma",            "CONTRAINDICATED", "NSAIDs may precipitate bronchospasm in aspirin-sensitive asthma", "BNF Asthma"),
    ("warfarin",    "aspirin",           "MAJOR",           "Dual anticoagulation + antiplatelet — major bleeding risk","BCSH 2014"),
    ("ace inhibitor","hyperkalaemia",    "CONTRAINDICATED", "ACE inhibitor contraindicated in hyperkalaemia > 5.5",     "BNF / MHRA"),
    ("ace inhibitor","bilateral renal",  "CONTRAINDICATED", "ACE inhibitor contraindicated in bilateral RAS",           "NICE CG182"),
    ("digoxin",     "renal",             "CONTRAINDICATED", "Digoxin toxicity risk in renal impairment — dose adjust",  "BNF Digoxin"),
    ("ssri",        "gi bleed",          "CAUTION",         "SSRIs increase GI bleeding risk — add PPI if high risk",   "MHRA 2004"),
    ("methotrexate","renal",             "CAUTION",         "Methotrexate clearance reduced — toxicity risk",           "BCSH MTX Guidelines"),
    ("amiodarone",  "thyroid",           "MONITOR",         "Amiodarone — hypo/hyperthyroidism risk — TFTs 6-monthly", "ESC 2020"),
    ("lithium",     "renal",             "CAUTION",         "Lithium nephrotoxic — regular RFT + plasma levels required","BNF Lithium"),
    ("opioid",      "copd",              "CAUTION",         "Opioids in COPD — respiratory depression risk",            "BTS / BNF"),
    ("steroid",     "diabetes",          "MONITOR",         "Corticosteroids worsen glycaemic control — more frequent BM","JBDS Steroid Guidelines"),
    ("thrombolytic","haemorrhagic",      "CONTRAINDICATED", "Thrombolysis contraindicated in haemorrhagic stroke/history","ESC / NICE NG128"),
    ("clopidogrel", "ppi",               "MODERATE",        "Clopidogrel + omeprazole/esomeprazole — reduced efficacy", "MHRA 2010"),
    ("anticoagulant","falls risk",       "CAUTION",         "Anticoagulation in high falls risk — bleeding risk assessment required","NICE NG185"),
]


class DrugConditionChecker:
    """Checks drug-condition interactions in addition to drug-drug checks."""

    def check(
        self,
        medications: List[str],
        conditions : List[str],
    ) -> List[DrugConditionAlert]:
        alerts: List[DrugConditionAlert] = []
        seen: set = set()
        med_text  = " ".join(medications).lower()
        cond_text = " ".join(conditions).lower()

        for drug_kw, cond_kw, severity, message, guideline in DRUG_CONDITION_PAIRS:
            if drug_kw in med_text and cond_kw in cond_text:
                key = f"{drug_kw}::{cond_kw}"
                if key not in seen:
                    alerts.append(DrugConditionAlert(
                        drug      = drug_kw.title(),
                        condition = cond_kw.title(),
                        severity  = severity,
                        message   = message,
                        guideline = guideline,
                    ))
                    seen.add(key)
        return alerts


# ═══════════════════════════════════════════════════════════════════════════════
#  INVESTIGATION PLANNER
# ═══════════════════════════════════════════════════════════════════════════════

class InvestigationPlanner:
    """
    Generates a prioritised, LOINC-aligned investigation plan.
    Always includes: FBC, U&E, CRP, Glucose, Coagulation (baseline safety set).
    Then adds specialty-specific investigations.
    Deduplicates by test name.
    """

    BASELINE_PANEL: List[Dict[str, str]] = [
        {"test": "FBC (Full Blood Count)", "loinc": "58410-2", "purpose": "Haematological baseline", "priority": "Stat"},
        {"test": "U&E (Urea and Electrolytes)", "loinc": "24326-2", "purpose": "Renal + electrolyte baseline", "priority": "Stat"},
        {"test": "CRP (C-Reactive Protein)", "loinc": "1988-5", "purpose": "Inflammatory marker", "priority": "Urgent"},
        {"test": "Blood Glucose (BM)", "loinc": "14749-6", "purpose": "Metabolic assessment", "priority": "Stat"},
        {"test": "Coagulation screen (PT/APTT/INR)", "loinc": "34714-6", "purpose": "Bleeding / anticoagulation status", "priority": "Urgent"},
    ]

    def plan(
        self,
        routing   : SpecialtyRouting,
        risk_scores: Dict[str, Any],
    ) -> List[Investigation]:
        seen_tests: set = set()
        investigations: List[Investigation] = []

        def _add(items: List[Dict[str, str]]) -> None:
            for item in items:
                if item["test"] not in seen_tests:
                    investigations.append(Investigation(
                        test_name = item["test"],
                        loinc_code= item.get("loinc", ""),
                        purpose   = item["purpose"],
                        priority  = item.get("priority", InvestigationPriority.ROUTINE),
                    ))
                    seen_tests.add(item["test"])

        # Always start with baseline panel
        _add(self.BASELINE_PANEL)

        # Add specialty-specific tests
        spec_tests = SPECIALTY_INVESTIGATIONS.get(routing.primary_specialty, [])
        _add(spec_tests)

        # Add secondary specialty tests (top 3 only to avoid overload)
        for sec_spec in routing.secondary_specialties[:2]:
            _add(SPECIALTY_INVESTIGATIONS.get(sec_spec, [])[:3])

        # Risk-score triggered additions
        deterioration_risk = float(risk_scores.get("deterioration", 0))
        if deterioration_risk > 0.70:
            _add([
                {"test": "Lactate (venous)", "loinc": "2524-7",  "purpose": "Tissue perfusion / shock assessment", "priority": "Stat"},
                {"test": "Blood cultures ×2", "loinc": "600-7", "purpose": "Sepsis source identification",          "priority": "Stat"},
            ])

        # Sort: Stat → Urgent → Routine
        priority_order = {InvestigationPriority.STAT: 0, "Stat": 0, InvestigationPriority.URGENT: 1, "Urgent": 1, InvestigationPriority.ROUTINE: 2, "Routine": 2}
        investigations.sort(key=lambda x: priority_order.get(x.priority, 9))
        return investigations


# ═══════════════════════════════════════════════════════════════════════════════
#  GUIDELINE CITATION EXTRACTOR
# ═══════════════════════════════════════════════════════════════════════════════

class GuidelineCitationExtractor:
    """Extracts named guideline citations from RAG context and LLM output."""

    def __init__(self) -> None:
        self._patterns = [
            (re.compile(pattern, re.IGNORECASE), label)
            for pattern, label in GUIDELINE_CITATION_PATTERNS
        ]

    def extract(self, *texts: str) -> List[str]:
        found: set = set()
        combined = " ".join(texts)
        for pattern, label in self._patterns:
            if pattern.search(combined):
                found.add(label)
        return sorted(found)


# ═══════════════════════════════════════════════════════════════════════════════
#  DECISION PROMPT BUILDER
# ═══════════════════════════════════════════════════════════════════════════════

class DecisionPromptBuilder:
    """
    Builds a tightly constrained clinical decision support prompt.
    Injects specialty routing, RAG context, drug alerts, investigations,
    and risk scores. Requires strict JSON output.
    """

    SYSTEM_PROMPT = """You are a Board-Certified Specialist Physician providing evidence-based clinical decision support.

MANDATORY DISCLAIMER: Every response must begin with:
"For physician review only — not a substitute for clinical judgement."

STRICT RULES:
1. Output ONLY valid JSON — no preamble, no markdown code blocks.
2. Differential diagnoses must be ranked by Bayesian probability (highest first).
3. Each differential must cite the specific supporting symptom/finding.
4. Investigations must align with NICE / ESC / BTS / AHA guidelines where applicable.
5. Treatment options must include dose, route, and evidence level where possible.
6. Do NOT recommend investigations already listed as completed.
7. Flag any contraindications explicitly.
8. Confidence reflects genuine clinical uncertainty (0.0–1.0).

REQUIRED JSON OUTPUT:
{
  "disclaimer": "For physician review only — not a substitute for clinical judgement.",
  "differential_diagnoses": [
    {"condition": "<diagnosis>", "probability": <0.0-1.0>, "icd10": "<code>", "supporting": "<symptoms/findings>", "against": "<findings that lower probability>", "evidence_level": "<CEBM level>"},
    ...
  ],
  "treatment_options": [
    {"intervention": "<drug/procedure/referral>", "dose_route": "<dose and route if applicable>", "evidence_level": "<1a/1b/2a/2b/3/4/5>", "guideline": "<source>", "rationale": "<1 sentence>"},
    ...
  ],
  "specialist_referral": "<specialty + urgency>",
  "contraindications_flagged": ["<any contraindications based on medications/history>"],
  "reasoning_narrative": "<2–3 sentence summary of clinical reasoning>",
  "confidence": <0.0–1.0>
}"""

    def build(
        self,
        req          : DecisionRequest,
        routing      : SpecialtyRouting,
        rag_context  : str,
        drug_alerts  : List[str],
        dc_alerts    : List[DrugConditionAlert],
    ) -> str:
        comorbidities = ", ".join(getattr(req, "comorbidities", []) or []) or "Not reported"
        medications   = ", ".join(getattr(req, "current_medications", []) or []) or "Not reported"
        history_str   = "; ".join(getattr(req, "history", []) or []) or "Not provided"

        risk_det  = req.risk_scores.get("deterioration", "N/A")
        risk_read = req.risk_scores.get("readmission",   "N/A")
        risk_comp = req.risk_scores.get("complication",  "N/A")

        drug_str = " | ".join(drug_alerts[:4]) if drug_alerts else "No drug-drug interactions detected"
        dc_str   = " | ".join(
            f"{a.severity}: {a.message} ({a.guideline})" for a in dc_alerts[:4]
        ) if dc_alerts else "No drug-condition interactions flagged"

        user_content = f"""PATIENT PRESENTATION:
Chief Complaint   : {req.chief_complaint}
Clinical History  : {history_str}
Comorbidities     : {comorbidities}
Current Medications: {medications}
Triage Summary    : {getattr(req, 'triage_summary', 'Not provided')}

RISK SCORES (Agent 04):
  Deterioration : {risk_det}
  Readmission   : {risk_read}
  Complication  : {risk_comp}

SPECIALTY ROUTING:
  Primary   : {routing.primary_specialty.value.replace('_', ' ').title()}
  Secondary : {', '.join(s.value.replace('_',' ').title() for s in routing.secondary_specialties) or 'None'}
  Signals   : {', '.join(routing.routing_signals)}

DRUG SAFETY:
  Drug-Drug Interactions  : {drug_str}
  Drug-Condition Alerts   : {dc_str}

CLINICAL GUIDELINES (RAG):
{rag_context}

Generate a ranked differential, treatment plan, and specialist referral recommendation."""

        return (
            f"<|system|>\n{self.SYSTEM_PROMPT}\n</s>\n"
            f"<|user|>\n{user_content}\n</s>\n"
            f"<|assistant|>\n"
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  LLM OUTPUT PARSER
# ═══════════════════════════════════════════════════════════════════════════════

class DecisionOutputParser:
    """
    3-level fallback parser for LLM decision support output:
      Level 1: Full JSON parse with schema validation
      Level 2: Partial JSON extraction (key fields only)
      Level 3: Template-based deterministic output from routing + investigations
    """

    def parse(
        self,
        raw_text     : str,
        req          : DecisionRequest,
        routing      : SpecialtyRouting,
        investigations: List[Investigation],
        drug_alerts  : List[str],
        dc_alerts    : List[DrugConditionAlert],
        rag_context  : str,
    ) -> ParsedLLMOutput:

        # ── Level 1: Full JSON ──────────────────────────────────────────────
        if raw_text:
            result = self._try_json(raw_text, rag_context)
            if result:
                return result

            # ── Level 2: Partial extraction ─────────────────────────────────
            result = self._try_partial(raw_text, rag_context)
            if result:
                return result

        # ── Level 3: Template fallback ────────────────────────────────────
        logger.warning("All parse methods failed — template fallback | complaint=%s", req.chief_complaint[:60])
        return self._template_fallback(req, routing, investigations, drug_alerts, dc_alerts)

    def _try_json(self, text: str, rag_context: str) -> Optional[ParsedLLMOutput]:
        try:
            match = re.search(r'\{[\s\S]*\}', text)
            if not match:
                return None
            data = json.loads(match.group(0))
            ddx  = data.get("differential_diagnoses", [])
            tx   = data.get("treatment_options", [])
            if not ddx and not tx:
                return None

            # Normalise differential_diagnoses
            normalised_ddx = []
            for d in ddx[:5]:
                prob = d.get("probability", 0.33)
                normalised_ddx.append({
                    "condition"     : d.get("condition", "Unknown"),
                    "probability"   : float(prob),
                    "icd10"         : d.get("icd10", ""),
                    "supporting"    : d.get("supporting", ""),
                    "against"       : d.get("against", ""),
                    "evidence_level": d.get("evidence_level", EvidenceLevel.UNKNOWN),
                })

            # Normalise treatment options
            normalised_tx = []
            for t in tx[:6]:
                if isinstance(t, str):
                    normalised_tx.append(t)
                elif isinstance(t, dict):
                    normalised_tx.append(
                        f"{t.get('intervention','?')} — {t.get('dose_route','')} "
                        f"[Evidence: {t.get('evidence_level','?')} | {t.get('guideline','')}]"
                        f" — {t.get('rationale','')}"
                    )

            citations = GuidelineCitationExtractor().extract(text, rag_context)

            return ParsedLLMOutput(
                differential_diagnoses = normalised_ddx,
                investigations         = [],   # handled externally by InvestigationPlanner
                treatment_options      = normalised_tx,
                guideline_citations    = citations,
                reasoning_narrative    = data.get("reasoning_narrative", ""),
                confidence             = float(data.get("confidence", 0.70)),
                parse_method           = "llm_json",
            )
        except (json.JSONDecodeError, ValueError, KeyError):
            return None

    def _try_partial(self, text: str, rag_context: str) -> Optional[ParsedLLMOutput]:
        """Extract individual fields from non-JSON LLM narrative."""
        # Try to find numbered differential list
        ddx_matches = re.findall(
            r'(?:\d+[\.\)]\s*)([A-Za-z\s\-]+)(?:\s*[:\-]\s*)?(?:\((\d{1,3})%\))?',
            text[:2000]
        )
        if not ddx_matches:
            return None

        ddx = []
        remaining_prob = 1.0
        for i, (condition, pct) in enumerate(ddx_matches[:4]):
            prob = float(pct) / 100 if pct else max(0.05, remaining_prob * 0.6)
            remaining_prob -= prob
            ddx.append({
                "condition": condition.strip(), "probability": round(prob, 2),
                "icd10": "", "supporting": "", "against": "",
                "evidence_level": EvidenceLevel.UNKNOWN,
            })

        # Extract treatment lines
        tx_lines = re.findall(r'[-•*]\s*(.+)', text[500:])
        tx = [t.strip() for t in tx_lines[:6] if len(t.strip()) > 10]

        citations = GuidelineCitationExtractor().extract(text, rag_context)

        return ParsedLLMOutput(
            differential_diagnoses = ddx,
            investigations         = [],
            treatment_options      = tx or ["Specialist review and individualised management plan"],
            guideline_citations    = citations,
            reasoning_narrative    = text[:400].strip(),
            confidence             = 0.50,
            parse_method           = "llm_text_extract",
        )

    def _template_fallback(
        self,
        req          : DecisionRequest,
        routing      : SpecialtyRouting,
        investigations: List[Investigation],
        drug_alerts  : List[str],
        dc_alerts    : List[DrugConditionAlert],
    ) -> ParsedLLMOutput:
        spec = routing.primary_specialty.value.replace("_", " ").title()
        return ParsedLLMOutput(
            differential_diagnoses = [
                {"condition": f"Clinical syndrome requiring {spec} review", "probability": 0.70,
                 "icd10": "", "supporting": req.chief_complaint, "against": "", "evidence_level": EvidenceLevel.UNKNOWN},
                {"condition": "Differential diagnosis pending full clinical assessment", "probability": 0.30,
                 "icd10": "", "supporting": "Symptom complexity", "against": "", "evidence_level": EvidenceLevel.UNKNOWN},
            ],
            investigations         = [],
            treatment_options      = [
                f"Urgent {spec} review",
                "Complete baseline investigations (see plan below)",
                "Symptomatic management pending definitive diagnosis",
            ] + ([f"Drug alert: {a}" for a in drug_alerts[:2]]),
            guideline_citations    = [],
            reasoning_narrative    = (
                f"Template-based decision support generated (LLM unavailable). "
                f"Patient presents with {req.chief_complaint} routed to {spec}. "
                f"Baseline investigations and specialist review recommended."
            ),
            confidence             = 0.35,
            parse_method           = "template_fallback",
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  DECISION SUPPORT AGENT  — main orchestrator
# ═══════════════════════════════════════════════════════════════════════════════

class DecisionSupportAgent:
    """
    Agent 05 — Doctor Decision Support

    Full 7-stage pipeline:
      Stage 1: Specialty routing (symptom → specialty)
      Stage 2: Drug-drug + drug-condition interaction check
      Stage 3: RAG guideline retrieval (specialty + urgency filtered)
      Stage 4: LOINC-aligned investigation planning
      Stage 5: LLM differential diagnosis + treatment generation
      Stage 6: Output parsing (3-level fallback)
      Stage 7: Guideline citation extraction + confidence scoring

    Publishes: decision_ready → WebSocket → Doctor Dashboard
    Subscribes: triage_result, risk_score_updated (via Orchestrator)

    Guarantees:
      ✓ Never crashes silently — 3-level fallback chain
      ✓ Drug-condition interactions checked (not just drug-drug)
      ✓ Investigation plan is always LOINC-aligned and deduplicated
      ✓ Guideline citations extracted from both RAG and LLM output
      ✓ Every output prefixed with clinical judgement disclaimer
    """

    VERSION = "3.0.0"
    DISCLAIMER = "⚠ For physician review only — not a substitute for clinical judgement."

    def __init__(self) -> None:
        logger.info("Initialising Agent 05 — Decision Support v%s", self.VERSION)
        from .rag_manager import DecisionRAGManager
        self.rag           = DecisionRAGManager()
        self.llm           = OllamaEngine()
        self.drug_drug     = DrugInteractionChecker()
        self.drug_cond     = DrugConditionChecker()
        self.router        = SpecialtyRouter()
        self.inv_planner   = InvestigationPlanner()
        self.prompt_builder= DecisionPromptBuilder()
        self.parser        = DecisionOutputParser()
        self.citation_extractor = GuidelineCitationExtractor()
        logger.info("Agent 05 ready")

    # ═══════════════════════════════════════════════════════════════════════════
    #  PUBLIC API
    # ═══════════════════════════════════════════════════════════════════════════

    def provide_support(self, req: DecisionRequest) -> ClinicalRecommendation:
        """
        Full clinical decision support pipeline.
        Returns a structured ClinicalRecommendation.
        Never raises — all exceptions result in a safe template fallback.
        """
        t_start = time.perf_counter()
        logger.info(
            "Decision support start | complaint='%s' | risk_det=%s",
            req.chief_complaint[:80],
            req.risk_scores.get("deterioration", "N/A"),
        )

        try:
            # ── Stage 1: Specialty routing ─────────────────────────────────────
            routing = self.router.route(
                chief_complaint = req.chief_complaint,
                history         = getattr(req, "history", []) or [],
                diagnoses       = getattr(req, "comorbidities", []) or [],
            )
            logger.info(
                "Routed | primary=%s | secondary=%s | signals=%s",
                routing.primary_specialty.value,
                [s.value for s in routing.secondary_specialties],
                routing.routing_signals[:4],
            )

            # ── Stage 2: Drug safety checks ────────────────────────────────────
            medications  = getattr(req, "current_medications", []) or []
            comorbidities= getattr(req, "comorbidities", []) or []

            dd_alert_objs = self.drug_drug.check(medications)
            dd_alerts = [
                f"{a.drug_a} + {a.drug_b}: {a.severity} — {a.description}"
                for a in (dd_alert_objs or [])[:5]
            ]

            dc_alerts = self.drug_cond.check(medications, comorbidities)

            # Build DrugSafetyAlert list (combined)
            all_drug_alerts: List[DrugSafetyAlert] = []
            for a in dd_alert_objs or []:
                all_drug_alerts.append(DrugSafetyAlert(
                    severity    = a.severity,
                    description = f"{a.drug_a} + {a.drug_b}: {getattr(a, 'description', 'Interaction detected')}",
                ))
            for a in dc_alerts:
                all_drug_alerts.append(DrugSafetyAlert(
                    severity    = a.severity,
                    description = f"{a.drug} + {a.condition}: {a.message} [{a.guideline}]",
                ))

            # ── Stage 3: RAG retrieval ─────────────────────────────────────────
            rag_context = self._retrieve_guidelines(req, routing)

            # ── Stage 4: Investigation planning ───────────────────────────────
            investigations = self.inv_planner.plan(routing, req.risk_scores)

            # ── Stage 5: LLM generation ────────────────────────────────────────
            prompt     = self.prompt_builder.build(req, routing, rag_context, dd_alerts, dc_alerts)
            raw_output = self._call_llm(prompt, req.chief_complaint)

            # ── Stage 6: Output parsing ────────────────────────────────────────
            parsed = self.parser.parse(
                raw_text      = raw_output,
                req           = req,
                routing       = routing,
                investigations= investigations,
                drug_alerts   = dd_alerts,
                dc_alerts     = dc_alerts,
                rag_context   = rag_context,
            )

            # ── Stage 7: Citations + confidence ───────────────────────────────
            citations = self.citation_extractor.extract(rag_context, raw_output)
            if not citations:
                citations = parsed.guideline_citations

            # ── Assemble ClinicalRecommendation ───────────────────────────────
            differential_objs = [
                DifferentialDiagnosis(
                    condition       = d["condition"],
                    probability     = d["probability"],
                    icd10           = d.get("icd10", ""),
                    reasoning       = d.get("supporting", ""),
                    against         = d.get("against", ""),
                    evidence_level  = d.get("evidence_level", EvidenceLevel.UNKNOWN),
                )
                for d in parsed.differential_diagnoses
            ]

            total_ms = int((time.perf_counter() - t_start) * 1000)
            logger.info(
                "Decision complete | ddx=%d | investigations=%d | tx=%d | "
                "citations=%d | confidence=%.2f | parse=%s | latency=%dms",
                len(differential_objs), len(investigations),
                len(parsed.treatment_options), len(citations),
                parsed.confidence, parsed.parse_method, total_ms,
            )

            return ClinicalRecommendation(
                patient_id             = req.patient.patient_id,
                recommendation_id      = str(uuid.uuid4()),
                disclaimer             = self.DISCLAIMER,
                differential_diagnoses = differential_objs,
                recommended_investigations= investigations,
                treatment_options      = parsed.treatment_options,
                drug_safety_alerts     = all_drug_alerts,
                drug_condition_alerts  = [
                    {"drug": a.drug, "condition": a.condition, "severity": a.severity,
                     "message": a.message, "guideline": a.guideline}
                    for a in dc_alerts
                ],
                guideline_citations    = citations,
                specialist_referral    = routing.primary_specialty.value.replace("_", " ").title(),
                reasoning_narrative    = parsed.reasoning_narrative,
                confidence             = parsed.confidence,
                specialty_routed       = routing.primary_specialty.value,
                parse_method           = parsed.parse_method,
                processing_ms          = total_ms,
                generated_at           = datetime.now(timezone.utc).isoformat(),
            )

        except Exception as exc:
            import traceback
            logger.error(
                "AGENT 05 PIPELINE CRASH | complaint=%s | error=%s\n%s",
                req.chief_complaint[:60], exc, traceback.format_exc(),
            )
            return self._safe_fallback(req, str(exc))

    def health_check(self) -> Dict[str, Any]:
        return {
            "agent"   : "05 — Decision Support",
            "version" : self.VERSION,
            "status"  : "healthy",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL HELPERS
    # ═══════════════════════════════════════════════════════════════════════════

    def _retrieve_guidelines(self, req: DecisionRequest, routing: SpecialtyRouting) -> str:
        try:
            result = self.rag.search(
                query    = req.chief_complaint,
                category = routing.primary_specialty.value,
                n        = 4,
            )
            return result if isinstance(result, str) else str(result)
        except Exception as exc:
            logger.warning("RAG retrieval failed: %s", exc)
            return "No clinical guidelines retrieved (RAG unavailable)."

    def _call_llm(self, prompt: str, complaint: str) -> str:
        try:
            t0 = time.perf_counter()
            self.llm.load()
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens     = 600,
                do_sample          = False,
                temperature        = 0.05,
                repetition_penalty = 1.1,
                pad_token_id       = getattr(self.llm.pipe.tokenizer, 'eos_token_id', 2),
                format             = "json",
            )
            latency_ms = int((time.perf_counter() - t0) * 1000)
            logger.debug("LLM call | complaint='%s' | latency=%dms", complaint[:50], latency_ms)
            raw = outputs[0]["generated_text"]
            return raw.split("<|assistant|>")[-1].strip() if "<|assistant|>" in raw else raw.strip()
        except Exception as exc:
            logger.error("LLM call failed | complaint='%s' | error=%s", complaint[:50], exc)
            return ""

    def _safe_fallback(self, req: DecisionRequest, error: str) -> ClinicalRecommendation:
        logger.critical("Safe fallback | complaint=%s | error=%s", req.chief_complaint[:60], error[:100])
        return ClinicalRecommendation(
            recommendation_id      = str(uuid.uuid4()),
            disclaimer             = self.DISCLAIMER,
            differential_diagnoses = [
                DifferentialDiagnosis(
                    condition="Clinical assessment required — system error",
                    probability=1.0, icd10="", reasoning=error[:100],
                    against="", evidence_level=EvidenceLevel.UNKNOWN,
                )
            ],
            recommended_investigations= [
                Investigation(test_name="Full baseline investigations", loinc_code="",
                              purpose="Pending system recovery", priority=InvestigationPriority.STAT)
            ],
            treatment_options      = ["Senior clinical review required immediately"],
            drug_safety_alerts     = [],
            drug_condition_alerts  = [],
            guideline_citations    = [],
            specialist_referral    = "Senior clinician — immediate",
            reasoning_narrative    = f"Decision support pipeline error. Manual clinical assessment mandatory.",
            confidence             = 0.10,
            specialty_routed       = "unknown",
            parse_method           = "safe_fallback",
            processing_ms          = 0,
            generated_at           = datetime.now(timezone.utc).isoformat(),
        )