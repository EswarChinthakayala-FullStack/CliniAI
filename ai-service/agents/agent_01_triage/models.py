"""
Agent 01 — Symptom Triage Agent
Data Models: Input/Output schemas for clinical triage pipeline.
"""
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime


class PatientInput(BaseModel):
    """Full patient context submitted for symptom triage."""
    patient_id: str = Field(..., example="PAT-12345")
    symptom_text: str = Field(..., example="Severe chest pain radiating to left arm with sweating.")
    severity: int = Field(..., ge=1, le=10, example=9,
                         description="Patient-reported severity 1 (mild) – 10 (unbearable)")
    duration_days: int = Field(..., ge=0, example=1)
    age: int = Field(..., ge=0, le=120, example=55)
    sex: str = Field(..., example="Male")
    conditions: List[str] = Field(default_factory=list, example=["Diabetes", "Hypertension"])
    medications: List[str] = Field(default_factory=list, example=["Metformin", "Lisinopril"])


class TriageResult(BaseModel):
    """Complete structured output from the Symptom Triage pipeline."""
    triage_id: str
    patient_id: str

    # Core Classification
    urgency_tier: int = Field(..., ge=1, le=5, description="1=Emergency, 5=Self-care")
    urgency_label: str = Field(..., example="Emergency")
    target_response: str = Field(default="Unknown", example="<15 min")

    # Clinical Narrative
    triage_summary: str
    recommended_action: str

    # Differential & ICD-10
    differential_diagnosis: List[str] = []
    icd10_hints: List[Dict[str, str]] = []
    icd10_suggestions: List[str] = []

    # Risk Indicators
    red_flags_detected: List[str] = []
    drug_alerts: List[Dict[str, str]] = []
    news2_estimate: int = Field(default=0, description="National Early Warning Score 2 estimate")
    comorbidity_risk: float = Field(default=0.0, ge=0.0, le=1.0)

    # AI Metadata
    reasoning: List[str] = []
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    requires_alert: bool = False
    llm_used: bool = False
    parse_method: str = "unknown"
    processing_ms: int = 0
    assessed_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")
