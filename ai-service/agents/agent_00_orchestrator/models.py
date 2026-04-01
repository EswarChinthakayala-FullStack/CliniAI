from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime

class SymptomSubmission(BaseModel):
    patient_id: str
    symptoms: str
    severity: int
    duration: int
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")

class OrchestrationResponse(BaseModel):
    status: str
    pipeline_id: str
    message: str
