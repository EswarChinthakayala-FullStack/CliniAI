from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime

class Prescription(BaseModel):
    id: str
    medication_name: str
    drug_code: Optional[str] = "GENERIC"
    dosage: str
    frequency: str
    remaining_doses: int = 30
    is_critical: bool = False
    status: str = "active"
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None

class AdherenceRecord(BaseModel):
    medication_name: str
    taken_timestamp: datetime
    status: str # Taken | Missed | Delayed

    @property
    def date(self):
        return self.taken_timestamp

class MedicationItem(BaseModel):
    drug_name: str
    dosage: str
    frequency: str
    last_taken: str

class MedicationReport(BaseModel):
    patient_id: str
    prescriptions: List[Prescription] = []
    medications: List[MedicationItem] = [] # For compatibility with main.py
    adherence_history: List[AdherenceRecord] = []
    adherence_logs: List[Any] = [] # For compatibility with main.py
    reported_side_effects: List[str] = []

class MedicationAnalysis(BaseModel):
    patient_id: str
    adherence_scores: Dict[str, float] # percentage
    adherence_metadata: Dict[str, Any] = {} # Summary metrics for frontend
    side_effect_flags: List[str] = []
    refill_reminders: List[str] = []
    interaction_warnings: List[str] = [] # Added missing field
    patient_instructions: str = "" 
    adjustment_recommendations: List[str] = []
    # Pipeline context carry-over
    urgency_tier: Optional[int] = None
    triage_summary: Optional[str] = None
    risk_scores: Dict[str, float] = {}
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

