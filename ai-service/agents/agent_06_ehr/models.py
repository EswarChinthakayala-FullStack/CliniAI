from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime

class PatientDemographics(BaseModel):
    patient_id: str
    name: str
    age: int
    gender: str
    contact: str

class Medication(BaseModel):
    name: str
    dosage: str
    frequency: str
    prescribed_date: str
    drug_class: Optional[str] = None

class LabResult(BaseModel):
    test_name: str
    value: str
    unit: str
    date: str
    status: str # Normal | Abnormal | Critical

class EHRRecord(BaseModel):
    patient_id: str
    demographics: PatientDemographics
    diagnoses: List[str]
    active_problems: List[str]
    medications: List[Medication]
    lab_results: List[LabResult]
    allergies: List[str]
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")
    updated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")
    fhir_version: Optional[str] = "R4"

class ClinicalSummary(BaseModel):
    patient_id: str
    summary_text: str
    audit_id: str
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

class AuditLogEntry(BaseModel):
    audit_id: str
    patient_id: str
    accessed_by: str
    action: str # READ | WRITE | SUMMARY
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

class ClinicalNote(BaseModel):
    note_id: str
    patient_id: str
    doctor_id: str
    note_type: str
    doctor_name: Optional[str] = None
    subjective: Optional[str] = None
    objective: Optional[str] = None
    assessment: Optional[str] = None
    plan: Optional[str] = None
    free_text: Optional[str] = None
    ai_narrative: Optional[str] = None
    is_signed: bool = False
    signed_at: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")
