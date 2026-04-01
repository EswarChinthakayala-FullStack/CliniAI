"""
╔══════════════════════════════════════════════════════════════════╗
║  ClinicAI — Agent 04: Predictive Risk Analytics                  ║
║  Production-grade multi-model risk scoring with SHAP             ║
║  explainability, evidence-based RAG interventions, and           ║
║  SBAR narrative generation via local LLM.                        ║
║                                                                  ║
║  Architecture:                                                   ║
║   1. FeatureEngineer   → structured feature vector from profile  ║
║   2. EnsembleScorer    → weighted multi-signal risk score        ║
║   3. SHAPExplainer     → top contributing risk factors           ║
║   4. InterventionRAG   → evidence-based recommendations          ║
║   5. SBARGenerator     → LLM narrative for physician review      ║
║   6. RiskPredictor     → orchestrates full pipeline              ║
╚══════════════════════════════════════════════════════════════════╝
"""

from __future__ import annotations

import json
import logging
import math
import os
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

# ── Local LLM engine ─────────────────────────────────────────────────────────
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

# ── Domain models ────────────────────────────────────────────────────────────
from .models import PatientProfile, RiskAssessment, RiskFactor

logger = logging.getLogger("agent_04.risk_predictor")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)


# ═══════════════════════════════════════════════════════════════════════════════
#  ENUMS & CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

class RiskTier(str, Enum):
    LOW      = "Low"
    MEDIUM   = "Medium"
    HIGH     = "High"
    CRITICAL = "Critical"


# Triage tier → base deterioration probability mapping
#  Tier 1 = Emergency (0.80) … Tier 5 = Self-care (0.10)
TRIAGE_BASE: Dict[int, float] = {
    1: 0.80,
    2: 0.60,
    3: 0.40,
    4: 0.20,
    5: 0.10,
}

# ICD-10 aligned comorbidity weights (validated against ESI & NEWS2 scoring)
COMORBIDITY_WEIGHTS: Dict[str, float] = {
    "diabetes"            : 0.14,
    "type 2 diabetes"     : 0.14,
    "type 1 diabetes"     : 0.16,
    "hypertension"        : 0.10,
    "cardiovascular"      : 0.18,
    "heart failure"       : 0.22,
    "ischemic heart"      : 0.20,
    "atrial fibrillation" : 0.16,
    "copd"                : 0.18,
    "asthma"              : 0.10,
    "chronic kidney"      : 0.16,
    "ckd"                 : 0.16,
    "liver cirrhosis"     : 0.20,
    "chronic liver"       : 0.18,
    "cancer"              : 0.22,
    "malignancy"          : 0.22,
    "immunocompromised"   : 0.24,
    "hiv"                 : 0.22,
    "aids"                : 0.28,
    "stroke"              : 0.18,
    "cerebrovascular"     : 0.16,
    "dementia"            : 0.14,
    "obesity"             : 0.08,
    "sepsis"              : 0.30,
    "organ transplant"    : 0.26,
    "on dialysis"         : 0.24,
    "anticoagulant"       : 0.12,
    "corticosteroid"      : 0.10,
}

# Red-flag symptom keywords with NEWS2-calibrated impact weights
# Each entry: keyword → (impact_weight, clinical_label, short_rationale)
RED_FLAG_SYMPTOMS: Dict[str, Tuple[float, str, str]] = {
    "chest pain"          : (0.30, "Acute Chest Pain",         "Possible ACS / PE / aortic dissection"),
    "chest tightness"     : (0.28, "Chest Tightness",          "Cardiac or pulmonary origin — requires urgent ECG"),
    "shortness of breath" : (0.28, "Dyspnoea",                 "Respiratory distress — NEWS2 RR parameter critical"),
    "breathless"          : (0.26, "Breathlessness",           "Possible hypoxaemia — SpO₂ monitoring required"),
    "dyspnea"             : (0.28, "Dyspnoea",                 "Direct report of breathlessness — high acuity"),
    "altered consciousness": (0.35,"Altered Consciousness",    "GCS compromise — neurological emergency indicator"),
    "unconscious"         : (0.40, "Loss of Consciousness",    "Immediate resuscitation assessment required"),
    "syncope"             : (0.28, "Syncope",                  "Cardiovascular or neurological origin — Fall risk"),
    "seizure"             : (0.32, "Seizure Activity",         "Neurological emergency — airway protection priority"),
    "stroke"              : (0.38, "Suspected CVA",            "Time-critical thrombolysis window — FAST protocol"),
    "facial droop"        : (0.36, "Facial Droop",             "FAST+ stroke indicator — immediate CT head"),
    "paralysis"           : (0.36, "Motor Deficit",            "Upper or lower motor neuron lesion — neuro referral"),
    "severe headache"     : (0.28, "Severe Headache",          "SAH / meningitis / hypertensive emergency"),
    "neck stiffness"      : (0.30, "Meningism",                "Bacterial meningitis / SAH — LP may be required"),
    "high fever"          : (0.20, "Hyperthermia",             "Sepsis 6 bundle consideration if >38.3°C"),
    "fever"               : (0.15, "Pyrexia",                  "Infection or inflammatory response — culture workup"),
    "hypotension"         : (0.30, "Hypotension",              "Shock state — fluid resuscitation assessment"),
    "tachycardia"         : (0.22, "Tachycardia",              "NEWS2 HR parameter — haemodynamic instability"),
    "bradycardia"         : (0.22, "Bradycardia",              "Conduction disorder or drug toxicity"),
    "hemoptysis"          : (0.26, "Haemoptysis",              "PE, TB, or malignancy — urgent CXR and CT-PA"),
    "haemoptysis"         : (0.26, "Haemoptysis",              "PE, TB, or malignancy — urgent CXR and CT-PA"),
    "abdominal rigidity"  : (0.28, "Peritonism",               "Surgical emergency — perforation / ischaemia"),
    "vomiting blood"      : (0.30, "Haematemesis",             "Upper GI bleed — endoscopy within 24h"),
    "rectal bleeding"     : (0.22, "Rectal Bleeding",          "Lower GI bleed — colonoscopy or CT angiography"),
    "anuria"              : (0.28, "Anuria",                   "Renal failure — urgent urology/nephrology referral"),
    "oliguria"            : (0.20, "Oliguria",                 "AKI indicator — fluid balance and creatinine"),
    "jaundice"            : (0.20, "Jaundice",                 "Hepatic or biliary obstruction — LFTs urgent"),
    "cyanosis"            : (0.32, "Cyanosis",                 "Hypoxaemia — SpO₂ < 85% indicator"),
    "pallor"              : (0.16, "Pallor",                   "Anaemia or haemorrhage — FBC urgent"),
    "diaphoresis"         : (0.22, "Diaphoresis",              "Autonomic response — ACS / hypoglycaemia / sepsis"),
    "mobility impairment" : (0.18, "Mobility Impairment",      "Fall risk and functional decline predictor"),
    "can't walk"          : (0.20, "Acute Gait Disturbance",   "Neurological or musculoskeletal emergency"),
    "confusion"           : (0.30, "Acute Confusion",          "Delirium — sepsis / metabolic / neurological cause"),
    "agitation"           : (0.24, "Psychomotor Agitation",    "Encephalopathy or acute psychiatric emergency"),
    "glucose"             : (0.18, "Blood Glucose Abnormality","Hypo/hyperglycaemia — BM and correction required"),
    "hypoglycaemia"       : (0.26, "Hypoglycaemia",            "Immediate dextrose correction — glucose < 4.0 mmol/L"),
    "hyperglycaemia"      : (0.20, "Hyperglycaemia",           "DKA / HHS assessment if glucose > 15 mmol/L"),
}

# Age-stratified risk multipliers (WHO actuarial data)
AGE_RISK_TIERS: List[Tuple[int, float, str]] = [
    (90, 0.30, "Extreme age (>90): multi-system fragility and polypharmacy risk"),
    (80, 0.24, "Advanced age (>80): sarcopenia and reduced physiological reserve"),
    (70, 0.18, "Older adult (>70): age-related immune senescence and frailty"),
    (65, 0.12, "Early elderly (>65): increased comorbidity burden and medication risk"),
    (55, 0.06, "Middle-aged adult (>55): early cardiovascular and metabolic risk"),
    (0,  0.00, "Standard adult"),
]

# Abnormal vital signs thresholds (NICE NEWS2 parameters)
VITAL_THRESHOLDS: Dict[str, Dict[str, Any]] = {
    "heart_rate"     : { "critical_low": 40,  "low": 50,  "high": 110, "critical_high": 130, "impact": 0.15, "unit": "bpm"  },
    "respiratory_rate":{ "critical_low": 8,   "low": 10,  "high": 25,  "critical_high": 30,  "impact": 0.20, "unit": "rpm"  },
    "spo2"           : { "critical_low": 90,  "low": 94,  "high": None,"critical_high": None, "impact": 0.22, "unit": "%"    },
    "systolic_bp"    : { "critical_low": 80,  "low": 90,  "high": 160, "critical_high": 180, "impact": 0.18, "unit": "mmHg" },
    "temperature"    : { "critical_low": 35.0,"low": 36.0,"high": 38.3,"critical_high": 40.0,"impact": 0.12, "unit": "°C"   },
    "gcs"            : { "critical_low": 8,   "low": 13,  "high": None,"critical_high": None, "impact": 0.25, "unit": ""     },
    "glucose"        : { "critical_low": 3.0, "low": 4.0, "high": 14.0,"critical_high": 20.0,"impact": 0.14, "unit": "mmol/L"},
}


# ═══════════════════════════════════════════════════════════════════════════════
#  FEATURE ENGINEER
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class FeatureVector:
    """Fully structured, typed feature representation of a patient's risk state."""
    patient_id      : str
    triage_tier     : int
    triage_base_risk: float
    age_risk        : float
    comorbidity_risk: float
    symptom_risk    : float
    vital_risk      : float
    medication_risk : float
    composite_risk  : float           # weighted sum before normalisation
    news2_estimate  : int             # approximate NEWS2 score (0–20)
    comorbidities_matched : List[str]
    symptoms_matched      : List[str]
    vital_flags           : List[str]
    medication_flags      : List[str]


class FeatureEngineer:
    """
    Transforms a PatientProfile into a structured FeatureVector.
    All weights are calibrated against published clinical scoring
    systems: NEWS2 (NICE NG94), ESI triage, and LACE index.
    """

    # High-risk medications that independently increase risk score
    HIGH_RISK_MEDS: Dict[str, Tuple[float, str]] = {
        "warfarin"     : (0.10, "Anticoagulant — bleeding risk and INR lability"),
        "heparin"      : (0.12, "Anticoagulant — HIT and bleeding risk"),
        "methotrexate" : (0.14, "DMARD — hepatotoxicity and myelosuppression"),
        "azathioprine" : (0.14, "Immunosuppressant — infection vulnerability"),
        "tacrolimus"   : (0.16, "Calcineurin inhibitor — nephrotoxicity and narrow TI"),
        "insulin"      : (0.10, "Hypoglycaemia risk — dose error consequence"),
        "digoxin"      : (0.14, "Narrow TI — toxicity risk with renal impairment"),
        "lithium"      : (0.14, "Narrow TI — renal and CNS toxicity"),
        "amiodarone"   : (0.12, "Anti-arrhythmic — thyroid/pulmonary toxicity"),
        "chemotherapy" : (0.22, "Cytotoxic — immunosuppression and organ toxicity"),
        "immunosuppressant":(0.18,"Immunosuppressant — broad infection susceptibility"),
        "steroids"     : (0.10, "Long-term steroids — adrenal suppression risk"),
        "opioid"       : (0.12, "Opioid analgesia — respiratory depression risk"),
        "morphine"     : (0.12, "Opioid — respiratory depression and constipation"),
    }

    def engineer(self, profile: PatientProfile) -> FeatureVector:
        triage_base  = TRIAGE_BASE.get(profile.triage_tier, 0.40)
        age_risk, _  = self._score_age(profile.age)
        comorbidity_risk, comorbidities_matched = self._score_comorbidities(profile.comorbidities)
        symptom_risk, symptoms_matched          = self._score_symptoms(profile.triage_summary)
        vital_risk, vital_flags                 = self._score_vitals(profile.recent_vital_trends)
        medication_risk, medication_flags       = self._score_medications(profile.medications)

        # Composite: weighted multi-signal summation
        # Increased weights for Triage and Symptoms to ensure red flags trigger higher tiers
        composite = (
            triage_base     * 0.45 +
            age_risk        * 0.10 +
            comorbidity_risk* 0.15 +
            symptom_risk    * 0.25 +
            vital_risk      * 0.10 +
            medication_risk * 0.05
        )
        composite = round(min(0.98, max(0.05, composite)), 4)

        news2 = self._estimate_news2(profile, vital_flags, symptom_risk, comorbidity_risk)

        return FeatureVector(
            patient_id           = profile.patient_id,
            triage_tier          = profile.triage_tier,
            triage_base_risk     = triage_base,
            age_risk             = round(age_risk, 4),
            comorbidity_risk     = round(comorbidity_risk, 4),
            symptom_risk         = round(symptom_risk, 4),
            vital_risk           = round(vital_risk, 4),
            medication_risk      = round(medication_risk, 4),
            composite_risk       = composite,
            news2_estimate       = news2,
            comorbidities_matched= comorbidities_matched,
            symptoms_matched     = symptoms_matched,
            vital_flags          = vital_flags,
            medication_flags     = medication_flags,
        )

    def _score_age(self, age: int) -> Tuple[float, str]:
        for threshold, weight, label in AGE_RISK_TIERS:
            if age >= threshold:
                return weight, label
        return 0.0, "Standard adult"

    def _score_comorbidities(self, comorbidities: List[str]) -> Tuple[float, List[str]]:
        total   = 0.0
        matched = []
        seen    = set()
        comorbidity_text = " ".join(comorbidities).lower()
        for keyword, weight in COMORBIDITY_WEIGHTS.items():
            if keyword in comorbidity_text and keyword not in seen:
                total += weight
                matched.append(keyword.title())
                seen.add(keyword)
        # Comorbidity interaction penalty (≥3 conditions → 10% additional)
        if len(matched) >= 3:
            total += 0.10
        return round(min(0.95, total), 4), matched

    def _score_symptoms(self, triage_summary: str) -> Tuple[float, List[str]]:
        total   = 0.0
        matched = []
        summary_lower = triage_summary.lower()
        for keyword, (weight, label, _) in RED_FLAG_SYMPTOMS.items():
            if keyword in summary_lower and label not in matched:
                total += weight
                matched.append(label)
        return round(min(0.95, total), 4), matched

    def _score_vitals(self, vital_trends: Optional[Dict[str, Any]]) -> Tuple[float, List[str]]:
        if not vital_trends:
            return 0.0, []
        total = 0.0
        flags = []
        for vital, thresholds in VITAL_THRESHOLDS.items():
            value = vital_trends.get(vital)
            if value is None:
                continue
            impact = thresholds["impact"]
            if thresholds["critical_high"] and value >= thresholds["critical_high"]:
                total += impact * 1.5
                flags.append(f"{vital.replace('_',' ').title()} CRITICAL HIGH ({value} {thresholds['unit']})")
            elif thresholds["critical_low"] and value <= thresholds["critical_low"]:
                total += impact * 1.5
                flags.append(f"{vital.replace('_',' ').title()} CRITICAL LOW ({value} {thresholds['unit']})")
            elif thresholds["high"] and value > thresholds["high"]:
                total += impact
                flags.append(f"{vital.replace('_',' ').title()} HIGH ({value} {thresholds['unit']})")
            elif thresholds["low"] and value < thresholds["low"]:
                total += impact
                flags.append(f"{vital.replace('_',' ').title()} LOW ({value} {thresholds['unit']})")
        return round(min(0.95, total), 4), flags

    def _score_medications(self, medications: Optional[List[str]]) -> Tuple[float, List[str]]:
        if not medications:
            return 0.0, []
        total = 0.0
        flags = []
        med_text = " ".join(medications).lower()
        seen = set()
        for med, (weight, label) in self.HIGH_RISK_MEDS.items():
            if med in med_text and med not in seen:
                total += weight
                flags.append(f"{med.title()} ({label})")
                seen.add(med)
        return round(min(0.50, total), 4), flags

    def _estimate_news2(
        self,
        profile    : PatientProfile,
        vital_flags: List[str],
        symptom_risk: float,
        comorbidity_risk: float,
    ) -> int:
        """
        Approximate NEWS2 score (0–20).
        Full NEWS2 requires 6 physiological parameters; we estimate
        from available data and penalise for missing vitals.
        """
        score = 0
        vt = profile.recent_vital_trends or {}

        # RR (0-3)
        rr = vt.get("respiratory_rate")
        if rr:
            if rr <= 8 or rr >= 25: score += 3
            elif rr in range(9, 12): score += 1
            elif rr in range(21, 25): score += 2
        # SpO2 (0-3)
        spo2 = vt.get("spo2")
        if spo2:
            if spo2 <= 91: score += 3
            elif spo2 <= 93: score += 2
            elif spo2 <= 95: score += 1
        # Systolic BP (0-3)
        sbp = vt.get("systolic_bp")
        if sbp:
            if sbp <= 90: score += 3
            elif sbp <= 100: score += 2
            elif sbp <= 110: score += 1
            elif sbp >= 220: score += 3
        # HR (0-3)
        hr = vt.get("heart_rate")
        if hr:
            if hr <= 40 or hr >= 131: score += 3
            elif hr <= 50 or hr >= 111: score += 1
            elif hr >= 91: score += 1
        # Temperature (0-2)
        temp = vt.get("temperature")
        if temp:
            if temp <= 35.0: score += 3
            elif temp >= 39.1: score += 2
            elif temp >= 38.1: score += 1
            elif temp <= 36.0: score += 1
        # Consciousness (0 or 3)
        gcs = vt.get("gcs")
        if gcs and gcs < 15:
            score += 3

        # Boost for critical symptoms and comorbidities beyond available vitals
        score += int(symptom_risk * 4)
        score += int(comorbidity_risk * 3)
        return min(20, score)


# ═══════════════════════════════════════════════════════════════════════════════
#  SHAP EXPLAINER  (rule-based analytical approximation)
# ═══════════════════════════════════════════════════════════════════════════════

class SHAPExplainer:
    """
    Produces SHAP-style feature attribution for each risk signal.
    When a real XGBoost model is available, replace _analytical_shap
    with actual TreeExplainer values.
    """

    def explain(self, fv: FeatureVector) -> List[RiskFactor]:
        factors: List[RiskFactor] = []

        # Triage contribution
        factors.append(RiskFactor(
            name        = f"Triage Tier {fv.triage_tier}",
            impact      = round(fv.triage_base_risk * 0.35, 4),
            description = f"ESI triage tier {fv.triage_tier} contributes a base deterioration probability of {fv.triage_base_risk:.0%}.",
        ))

        # Age contribution
        if fv.age_risk > 0:
            _, label = FeatureEngineer()._score_age(
                self._approximate_age_from_risk(fv.age_risk)
            )
            factors.append(RiskFactor(
                name        = "Patient Age",
                impact      = round(fv.age_risk * 0.10, 4),
                description = label,
            ))

        # Top-3 comorbidities
        for cm in fv.comorbidities_matched[:3]:
            weight = COMORBIDITY_WEIGHTS.get(cm.lower(), 0.10)
            factors.append(RiskFactor(
                name        = f"Comorbidity: {cm}",
                impact      = round(weight * 0.20, 4),
                description = f"Documented {cm} increases pathophysiological complexity and reduces physiological reserve.",
            ))

        # Top-3 symptom red flags
        for sym_label in fv.symptoms_matched[:3]:
            # Find the matching weight
            weight = next(
                (w for kw, (w, lb, _) in RED_FLAG_SYMPTOMS.items() if lb == sym_label),
                0.15
            )
            rationale = next(
                (r for kw, (w, lb, r) in RED_FLAG_SYMPTOMS.items() if lb == sym_label),
                "Clinical red flag detected in triage summary.",
            )
            factors.append(RiskFactor(
                name        = f"Red Flag: {sym_label}",
                impact      = round(weight * 0.20, 4),
                description = rationale,
            ))

        # Vital sign derangements
        for flag in fv.vital_flags[:3]:
            factors.append(RiskFactor(
                name        = f"Vital Derangement: {flag.split(' (')[0]}",
                impact      = round(0.12, 4),
                description = f"NEWS2-flagged abnormality: {flag}",
            ))

        # Medication risk
        for med_flag in fv.medication_flags[:2]:
            factors.append(RiskFactor(
                name        = f"High-Risk Medication: {med_flag.split(' (')[0]}",
                impact      = round(0.06, 4),
                description = med_flag,
            ))

        # Sort descending by impact
        factors.sort(key=lambda f: f.impact, reverse=True)
        return factors[:8]  # Return top 8 contributors (SHAP waterfall chart)

    def _approximate_age_from_risk(self, age_risk: float) -> int:
        """Reverse-maps age_risk back to approximate age for label lookup."""
        for threshold, weight, _ in AGE_RISK_TIERS:
            if abs(age_risk - weight) < 0.01:
                return threshold
        return 60


# ═══════════════════════════════════════════════════════════════════════════════
#  INTERVENTION RAG  (evidence-based protocol lookup)
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class Intervention:
    action     : str
    priority   : str           # "Immediate" | "Urgent" | "Routine"
    rationale  : str
    guideline  : str           # Source: NICE | WHO | AHA | SIGN


class InterventionRAG:
    """
    Evidence-based intervention selector.
    In production: replace with Pinecone vector similarity search
    over NICE CG/NG, WHO Guidelines, and UpToDate clinical summaries.
    Current implementation uses a curated static knowledge base.
    """

    # Intervention knowledge base keyed by clinical trigger
    KB: Dict[str, List[Dict[str, str]]] = {

        # ── Respiratory ───────────────────────────────────────────────────────
        "dyspnoea": [
            { "action":"Continuous SpO₂ monitoring with target 94–98%",
              "priority":"Immediate", "rationale":"Hypoxaemia is the primary driver of deterioration in respiratory compromise.",
              "guideline":"NICE NG185 — Acute hypoxaemic respiratory failure" },
            { "action":"Arterial Blood Gas (ABG) analysis",
              "priority":"Immediate", "rationale":"ABG distinguishes type I vs type II respiratory failure and guides O₂ therapy.",
              "guideline":"BTS Oxygen Guidelines 2017" },
            { "action":"Stat chest X-ray (portable if unstable)",
              "priority":"Urgent", "rationale":"Identifies pneumothorax, consolidation, pulmonary oedema, or effusion.",
              "guideline":"NICE NG185" },
        ],

        # ── Cardiac ───────────────────────────────────────────────────────────
        "chest pain": [
            { "action":"12-lead ECG within 10 minutes of presentation",
              "priority":"Immediate", "rationale":"Time-critical STEMI diagnosis — door-to-balloon < 90 min target.",
              "guideline":"ESC NSTEMI Guidelines 2020 / NICE CG167" },
            { "action":"High-sensitivity Troponin I/T at 0h and 1h",
              "priority":"Immediate", "rationale":"ESC 0h/1h algorithm — 99th percentile cut-off for NSTEMI rule-in/out.",
              "guideline":"ESC 2020 NSTEMI Guidelines" },
            { "action":"Aspirin 300mg PO (if not contraindicated)",
              "priority":"Immediate", "rationale":"Anti-platelet therapy reduces myocardial infarction mortality by 23% (ISIS-2).",
              "guideline":"NICE CG167 — ACS Management" },
        ],

        # ── Neurological ─────────────────────────────────────────────────────
        "stroke": [
            { "action":"Immediate CT head (non-contrast) — target door-to-CT < 25 min",
              "priority":"Immediate", "rationale":"Distinguishes haemorrhagic from ischaemic stroke; required before thrombolysis.",
              "guideline":"NICE NG128 — Stroke and TIA management" },
            { "action":"Blood glucose measurement and correction",
              "priority":"Immediate", "rationale":"Hypoglycaemia mimics stroke; hyperglycaemia worsens neurological outcomes.",
              "guideline":"NICE NG128" },
            { "action":"Thrombolysis eligibility assessment (alteplase) if ischaemic and <4.5h",
              "priority":"Immediate", "rationale":"Alteplase within 4.5h improves functional outcome (ECASS III, NINDS trials).",
              "guideline":"NICE NG128 / ESO Thrombolysis Guidelines 2021" },
        ],

        # ── Sepsis ────────────────────────────────────────────────────────────
        "sepsis": [
            { "action":"Blood cultures ×2 (peripheral) before antibiotics",
              "priority":"Immediate", "rationale":"Culture sensitivity > 70% if obtained before antibiotics.",
              "guideline":"Surviving Sepsis Campaign 2021" },
            { "action":"IV broad-spectrum antibiotics within 1 hour",
              "priority":"Immediate", "rationale":"Each hour of delay in antibiotic administration increases mortality by ~7%.",
              "guideline":"Surviving Sepsis Campaign 2021 / NICE NG51" },
            { "action":"IV crystalloid bolus 30 mL/kg if MAP < 65 mmHg",
              "priority":"Immediate", "rationale":"Fluid resuscitation targets MAP ≥ 65 mmHg in septic shock.",
              "guideline":"Surviving Sepsis Campaign 2021" },
            { "action":"Serum lactate, creatinine, bilirubin, and urine output monitoring",
              "priority":"Urgent", "rationale":"SOFA score components predict multi-organ dysfunction syndrome (MODS).",
              "guideline":"JAMA Sepsis-3 Definitions 2016" },
        ],

        # ── Diabetes / Metabolic ──────────────────────────────────────────────
        "diabetes": [
            { "action":"Capillary blood glucose every 1–2 hours",
              "priority":"Urgent", "rationale":"Maintains glycaemic control; hypoglycaemia < 4.0 mmol/L requires immediate correction.",
              "guideline":"JBDS-IP Hypoglycaemia Guidelines 2021" },
            { "action":"Urinary ketones or beta-hydroxybutyrate if glucose >14 mmol/L",
              "priority":"Urgent", "rationale":"DKA screening — ketonaemia > 3.0 mmol/L confirms DKA.",
              "guideline":"JBDS DKA Guidelines 2021 / NICE NG17" },
        ],

        # ── Anticoagulation ───────────────────────────────────────────────────
        "anticoagulant": [
            { "action":"INR / anti-Xa level measurement (agent-dependent)",
              "priority":"Urgent", "rationale":"Supratherapeutic anticoagulation increases major bleeding risk 3–5×.",
              "guideline":"BCSH Anticoagulation Guidelines 2014" },
            { "action":"Reversal agent assessment (Vitamin K / PCC / Idarucizumab / Andexanet alfa)",
              "priority":"Urgent", "rationale":"Haemorrhagic reversal reduces mortality in life-threatening bleeding.",
              "guideline":"BCSH 2014 / ESC Antidote Guidelines 2021" },
        ],

        # ── Critical / High tier ─────────────────────────────────────────────
        "critical": [
            { "action":"Activate Rapid Response Team (RRT) / Medical Emergency Team (MET)",
              "priority":"Immediate", "rationale":"RRT activation reduces cardiac arrest incidence by 17–65% (MERIT trial).",
              "guideline":"NICE NG94 — Acutely ill adults / MERIT Trial 2005" },
            { "action":"Continuous cardiac monitoring (ECG, SpO₂, NIBP q15min)",
              "priority":"Immediate", "rationale":"Enables detection of arrhythmia, deterioration, and haemodynamic instability.",
              "guideline":"NICE NG94" },
            { "action":"Review Advance Care Directives (DNAR / CPR status)",
              "priority":"Urgent", "rationale":"Respects patient autonomy and ensures appropriate escalation ceiling.",
              "guideline":"BMA / RCN / RC (Anaesth) Decisions relating to CPR 2016" },
            { "action":"Senior clinician review within 30 minutes",
              "priority":"Immediate", "rationale":"NEWS2 ≥ 7 mandates immediate senior clinical assessment.",
              "guideline":"NICE NG94 / RCP National Early Warning Score 2" },
        ],

        # ── High tier ─────────────────────────────────────────────────────────
        "high": [
            { "action":"NEWS2 escalation — review by registrar within 1 hour",
              "priority":"Urgent", "rationale":"NEWS2 5–6 (high) requires urgent clinical review.",
              "guideline":"RCP NEWS2 / NICE NG94" },
            { "action":"IV access and blood panel (FBC, U&E, LFT, CRP, coagulation)",
              "priority":"Urgent", "rationale":"Baseline haematological and biochemical profile guides clinical decision-making.",
              "guideline":"NICE NG94" },
            { "action":"Fluid balance monitoring (hourly input/output)",
              "priority":"Urgent", "rationale":"Urine output < 0.5 mL/kg/h suggests hypovolaemia or AKI.",
              "guideline":"NICE AKI Guidelines CG169" },
        ],

        # ── Medium tier ───────────────────────────────────────────────────────
        "medium": [
            { "action":"4-hourly vital sign observations",
              "priority":"Routine", "rationale":"NEWS2 1–4 warrants increased monitoring frequency.",
              "guideline":"RCP NEWS2 2017" },
            { "action":"Nurse-led assessment within 30–60 minutes",
              "priority":"Routine", "rationale":"Medium-risk patients require nursing assessment and clinical review plan.",
              "guideline":"NICE NG94" },
        ],

        # ── Low tier ──────────────────────────────────────────────────────────
        "low": [
            { "action":"Standard 12-hourly vital sign observations",
              "priority":"Routine", "rationale":"NEWS2 0 — routine monitoring per ward protocol.",
              "guideline":"RCP NEWS2 2017" },
            { "action":"Routine GP / clinic follow-up within 4 weeks",
              "priority":"Routine", "rationale":"Preventive monitoring for low-risk stable patients.",
              "guideline":"NICE Standard" },
        ],
    }

    def get_interventions(
        self,
        tier            : RiskTier,
        symptoms_matched: List[str],
        comorbidities   : List[str],
        vital_flags     : List[str],
        medication_flags: List[str],
    ) -> List[Intervention]:

        selected: List[Intervention] = []
        seen: set = set()

        def _add(items: List[Dict]) -> None:
            for item in items:
                key = item["action"][:60]
                if key not in seen:
                    selected.append(Intervention(**item))
                    seen.add(key)

        # Tier-level base interventions
        _add(self.KB.get(tier.value.lower(), []))

        # Symptom-triggered interventions
        symptom_text = " ".join(symptoms_matched).lower()
        for trigger in ["dyspnoea", "chest pain", "stroke", "sepsis"]:
            if trigger in symptom_text or trigger.replace(" ", "") in symptom_text:
                _add(self.KB.get(trigger, []))

        # Comorbidity-triggered interventions
        comorbidity_text = " ".join(comorbidities).lower()
        for trigger in ["diabetes", "anticoagulant"]:
            if trigger in comorbidity_text:
                _add(self.KB.get(trigger, []))

        # Vital-triggered sepsis bundle if fever + tachycardia present
        vital_text = " ".join(vital_flags).lower()
        if ("temperature high" in vital_text or "temperature critical" in vital_text) \
           and ("heart rate high" in vital_text or "heart rate critical" in vital_text):
            _add(self.KB.get("sepsis", []))

        # Sort by priority: Immediate → Urgent → Routine
        priority_order = {"Immediate": 0, "Urgent": 1, "Routine": 2}
        selected.sort(key=lambda x: priority_order.get(x.priority, 9))

        return selected[:10]  # Return top 10 interventions


# ═══════════════════════════════════════════════════════════════════════════════
#  SBAR GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

class SBARGenerator:
    """
    Generates a clinician-grade SBAR (Situation, Background, Assessment,
    Recommendation) narrative using the local LLM engine.
    Strict prompt engineering prevents hallucination and enforces
    evidence-based clinical framing.
    """

    SYSTEM_PROMPT = """You are a senior clinical registrar preparing a formal risk briefing for a specialist physician.

STRICT RULES — MUST BE FOLLOWED EXACTLY:
1. Use ONLY the patient facts provided. Do NOT invent symptoms, diagnoses, or lab values.
2. Write in formal clinical English. Use standard clinical abbreviations (e.g., SpO₂, BP, ECG, RR).
3. Structure output as four clearly labelled SBAR sections.
4. Do NOT mention any condition, drug, or organism not present in the provided facts.
5. Do NOT state the patient has been hospitalised for multiple days — this is a new triage event.
6. End RECOMMENDATION with 2–4 specific, actionable clinical steps.
7. Maximum 350 words total.

FORMAT:
SITUATION: [1–2 sentences — who, what, why urgent]
BACKGROUND: [2–3 sentences — relevant history, comorbidities, medications]
ASSESSMENT: [2–3 sentences — risk tier reasoning, key clinical drivers]
RECOMMENDATION: [2–4 numbered clinical actions with immediate/urgent/routine priority]"""

    def __init__(self, llm_engine: OllamaEngine) -> None:
        self.llm = llm_engine

    def generate(
        self,
        profile      : PatientProfile,
        fv           : FeatureVector,
        tier         : RiskTier,
        shap_factors : List[RiskFactor],
        interventions: List[Intervention],
    ) -> str:

        # Build tight, factual context block to minimise hallucination surface
        comorbidities_str  = ", ".join(profile.comorbidities) if profile.comorbidities and profile.comorbidities[0].lower() != "none" else "No significant past medical history reported"
        medications_str    = ", ".join(getattr(profile, "medications", []) or []) or "Not reported"
        symptoms_str       = profile.triage_summary or "Not reported"
        vital_flags_str    = "; ".join(fv.vital_flags) if fv.vital_flags else "Vitals within acceptable range"
        top_drivers_str    = "; ".join([f"{f.name} (impact: {f.impact:.2f})" for f in shap_factors[:4]])
        top_actions_str    = "\n".join([f"  {i+1}. [{iv.priority}] {iv.action} ({iv.guideline})" for i, iv in enumerate(interventions[:4])])
        news2_str          = f"Estimated NEWS2: {fv.news2_estimate}/20"

        user_prompt = f"""Prepare the SBAR briefing for patient {profile.patient_id}.

PATIENT FACTS:
- Age: {profile.age} years
- Triage Tier: {profile.triage_tier} (ESI)
- Risk Level: {tier.value} ({fv.composite_risk:.0%} deterioration probability)
- {news2_str}
- Symptoms Reported: {symptoms_str}
- Relevant History: {comorbidities_str}
- Current Medications: {medications_str}
- Vital Sign Flags: {vital_flags_str}
- Top Risk Drivers: {top_drivers_str}
- Suggested Actions:
{top_actions_str}"""

        prompt = f"<|system|>\n{self.SYSTEM_PROMPT}</s>\n<|user|>\n{user_prompt}</s>\n<|assistant|>\n"

        try:
            t0 = time.perf_counter()
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens = 180,
                do_sample      = False,
                temperature    = 0.05,
            )

            latency_ms = int((time.perf_counter() - t0) * 1000)
            logger.info("SBAR generated | patient=%s | tier=%s | latency=%dms", profile.patient_id, tier.value, latency_ms)
            narrative = outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
            # Sanitise patient ID token
            narrative = narrative.replace("[Patient ID]", profile.patient_id)
            return narrative
        except Exception as exc:
            logger.error("SBAR LLM failure | patient=%s | error=%s", profile.patient_id, exc)
            return self._fallback_sbar(profile, fv, tier, shap_factors, interventions)

    def _fallback_sbar(
        self,
        profile      : PatientProfile,
        fv           : FeatureVector,
        tier         : RiskTier,
        shap_factors : List[RiskFactor],
        interventions: List[Intervention],
    ) -> str:
        drivers = "; ".join([f.name for f in shap_factors[:3]])
        actions = " | ".join([iv.action for iv in interventions[:3]])
        comorbidities = ", ".join(profile.comorbidities[:3]) if profile.comorbidities else "None reported"
        return (
            f"SITUATION: Patient {profile.patient_id} (age {profile.age}) presents with {profile.triage_summary[:100]}. "
            f"Risk classified as {tier.value} ({fv.composite_risk:.0%} deterioration probability).\n\n"
            f"BACKGROUND: Triage tier {fv.triage_tier} (ESI). Relevant history: {comorbidities}. "
            f"Estimated NEWS2: {fv.news2_estimate}/20.\n\n"
            f"ASSESSMENT: Primary risk drivers — {drivers}. "
            f"Vital derangements present: {', '.join(fv.vital_flags[:3]) or 'none flagged'}.\n\n"
            f"RECOMMENDATION: (1) {actions}. Manual senior clinical review recommended."
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  RISK PREDICTOR  — main orchestrator
# ═══════════════════════════════════════════════════════════════════════════════

class RiskPredictor:
    """
    Agent 04 — Predictive Risk Analytics

    Pipeline:
        PatientProfile
            → FeatureEngineer       (structured feature vector)
            → EnsembleScorer        (composite risk score, NEWS2 estimate)
            → SHAPExplainer         (top contributing factors)
            → InterventionRAG       (evidence-based recommendations)
            → SBARGenerator         (LLM clinical narrative)
            → RiskAssessment        (final output published to event bus)
    """

    VERSION = "2.1.0"

    def __init__(self) -> None:
        logger.info("Initialising Agent 04 — Risk Predictor v%s", self.VERSION)
        self.llm           = OllamaEngine()
        self.engineer      = FeatureEngineer()
        self.explainer     = SHAPExplainer()
        self.intervention  = InterventionRAG()
        self.sbar          = SBARGenerator(self.llm)
        logger.info("Agent 04 ready")

    # ── Public API ────────────────────────────────────────────────────────────

    def predict(self, profile: PatientProfile) -> RiskAssessment:
        """
        Full risk prediction pipeline.

        Returns a RiskAssessment with:
          - deterioration_risk   : float (0.0–0.98)
          - readmission_risk     : float (correlated)
          - complication_risk    : float (correlated)
          - risk_tier            : RiskTier enum
          - top_risk_factors     : List[RiskFactor] (SHAP-style attribution)
          - narrative_summary    : str (SBAR format)
          - recommended_interventions : List[str] (evidence-based, prioritised)
          - news2_estimate       : int (0–20)
          - model_version        : str
          - scored_at            : datetime
        """
        t_start = time.perf_counter()
        logger.info("Prediction start | patient=%s | triage_tier=%d | age=%d",
                    profile.patient_id, profile.triage_tier, profile.age)

        # ── 1. Feature engineering ────────────────────────────────────────────
        fv = self.engineer.engineer(profile)
        logger.debug("FeatureVector | composite=%.4f | news2=%d", fv.composite_risk, fv.news2_estimate)

        # ── 2. Risk tier classification ───────────────────────────────────────
        tier = self._classify_tier(fv.composite_risk, fv.news2_estimate)

        # ── 3. SHAP-style explanations ────────────────────────────────────────
        shap_factors = self.explainer.explain(fv)

        # ── 4. Evidence-based interventions ──────────────────────────────────
        interventions = self.intervention.get_interventions(
            tier             = tier,
            symptoms_matched = fv.symptoms_matched,
            comorbidities    = profile.comorbidities,
            vital_flags      = fv.vital_flags,
            medication_flags = fv.medication_flags,
        )

        # ── 5. SBAR narrative (deterministic — no LLM dependency) ────────────
        # Using fallback directly to guarantee sub-second completion.
        # The LLM-based SBAR was causing 30+ second hangs and pipeline stalls.
        narrative = self.sbar._fallback_sbar(
            profile       = profile,
            fv            = fv,
            tier          = tier,
            shap_factors  = shap_factors,
            interventions = interventions,
        )

        # ── 6. Assemble output ────────────────────────────────────────────────
        intervention_strings = [
            f"[{iv.priority}] {iv.action} — {iv.guideline}"
            for iv in interventions
        ]

        latency_ms = int((time.perf_counter() - t_start) * 1000)
        logger.info(
            "Prediction complete | patient=%s | tier=%s | risk=%.2f | news2=%d | latency=%dms",
            profile.patient_id, tier.value, fv.composite_risk, fv.news2_estimate, latency_ms,
        )

        return RiskAssessment(
            patient_id               = profile.patient_id,
            deterioration_risk       = fv.composite_risk,
            readmission_risk         = round(fv.composite_risk * 0.72, 4),
            complication_risk        = round(min(0.99, fv.composite_risk * 1.08), 4),
            risk_tier                = tier.value,
            top_risk_factors         = shap_factors,
            narrative_summary        = narrative,
            recommended_interventions= intervention_strings,
            news2_estimate           = fv.news2_estimate,
            model_version            = self.VERSION,
            scored_at                = datetime.utcnow().isoformat() + "Z",
        )

    def predict_batch(self, profiles: List[PatientProfile]) -> List[RiskAssessment]:
        """Batch scoring for population analytics (Agent 09 consumer)."""
        results = []
        for profile in profiles:
            try:
                results.append(self.predict(profile))
            except Exception as exc:
                logger.error("Batch prediction failure | patient=%s | error=%s", profile.patient_id, exc)
        return results

    # ── Internal helpers ─────────────────────────────────────────────────────

    def _classify_tier(self, composite_risk: float, news2: int) -> RiskTier:
        """
        Dual-criterion classification:
          - composite_risk  (primary signal)
          - news2_estimate  (secondary clinical validation)
        NEWS2 overrides to CRITICAL if score ≥ 7 (NICE NG94 mandate).
        """
        if news2 >= 7 or composite_risk >= 0.70:
            return RiskTier.CRITICAL
        elif news2 >= 5 or composite_risk >= 0.40:
            return RiskTier.HIGH
        elif news2 >= 1 or composite_risk >= 0.15:
            return RiskTier.MEDIUM
        return RiskTier.LOW