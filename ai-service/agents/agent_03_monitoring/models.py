from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime
import uuid


class VitalReading(BaseModel):
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    heart_rate: Optional[float] = None # bpm
    blood_pressure_sys: Optional[float] = None # mmHg
    blood_pressure_dia: Optional[float] = None
    sp_o2: Optional[float] = None # %
    temperature: Optional[float] = None # °C
    respiration_rate: Optional[float] = None # breaths/min
    blood_glucose: Optional[float] = None # mg/dL

class PatientVitalsStream(BaseModel):
    patient_id: str
    readings: List[VitalReading]

class MonitoringAlert(BaseModel):
    alert_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    patient_id: str
    status: str # Normal | Warning | Critical
    news2_score: int = 0
    news2_escalation: str = "Routine"
    escalation_action: str = ""
    triggered_vitals: List[str] = []
    anomalous_params: List[str] = []
    cusum_alarmed: List[str] = []
    deteriorating: List[str] = []
    trend_summary: str
    reading_timestamp: str = ""
    generated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")


class MonitoringStatus(BaseModel):
    patient_id: str
    current_status: str
    news2_score: int = 0
    news2_escalation: str = "Routine"
    trend_analysis: str
    alerts: List[MonitoringAlert] = []
    vital_trends: List[Dict[str, Any]] = []
    flagged_parameters: List[str] = []
    cusum_alarms: List[str] = []
    medication_adherence_flag: bool = True
    processing_ms: int = 0
    assessed_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())

