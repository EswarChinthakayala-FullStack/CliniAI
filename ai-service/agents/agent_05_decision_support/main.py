from fastapi import FastAPI, HTTPException
from .models import DecisionRequest, ClinicalRecommendation, PatientContext, DoctorProfile
from .logic import DecisionSupportAgent
import uvicorn
import asyncio
import sys
import os

# Add parent path for event_bus
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

app = FastAPI(title="ClinicAI - Doctor Decision Support Agent (05)")
agent = DecisionSupportAgent()
bus = EventBus()

async def handle_clinical_updates(data: dict):
    """Callback for triage results, risk updates, or medication ready."""
    patient_id = data.get("patient_id") or data.get("triage_id", "UNKNOWN")
    print(f"Agent 05 received update for patient: {patient_id}")
    
    # Extract clinical context from the chained payload
    # Note: In a sequential pipeline, the data grows or includes a 'last_event'
    last_event = data.get("last_event", {})
    triage_info = data.get("triage_result") or last_event.get("triage_result") or data if "urgency_tier" in data else {}
    med_info = data.get("medication_report") or {}
    # Agent 07 puts context inside medication_report
    chief_complaint = triage_info.get("triage_summary") or data.get("triage_summary") or med_info.get("triage_summary") or "Unknown clinical presentation"
    
    # Create the structured request
    req = DecisionRequest(
        patient=PatientContext(
            patient_id=patient_id,
            current_symptoms=chief_complaint,
            triage_tier=int(triage_info.get("urgency_tier") or data.get("urgency_tier") or med_info.get("urgency_tier") or 3),
            risk_score=float(data.get("deterioration_risk") or data.get("risk_score") or med_info.get("deterioration_risk") or 0.5)
        ),
        doctor=DoctorProfile(doctor_id="DR-101", specialty="Emergency"),
        chief_complaint=chief_complaint,
        triage_summary=chief_complaint,
        history=data.get("history", []),
        comorbidities=data.get("comorbidities", []),
        current_medications=med_info.get("medications", []) or data.get("medications", []),
        risk_scores={
            "deterioration": float(data.get("deterioration_risk") or med_info.get("deterioration_risk") or 0.0),
            "readmission": float(data.get("readmission_risk") or med_info.get("readmission_risk") or 0.0),
            "complication": float(data.get("complication_risk") or med_info.get("complication_risk") or 0.0)
        }
    )
    
    # 🧪 Shared Memory Pattern: Include triage_id explicitly
    req_dict = result = agent.provide_support(req).model_dump()
    req_dict["triage_id"] = data.get("triage_id") or data.get("last_event", {}).get("triage_id")
    req_dict["urgency_tier"] = req.patient.triage_tier
    bus.publish("decision_ready", req_dict)


@app.on_event("startup")
async def startup_event():
    # Sequential Pipeline: Wait for Medication Analysis to be ready
    asyncio.create_task(bus.start_subscriber_task(
        stream_name="medication_ready",
        group_name="decision_group",
        consumer_name="agent_05",
        callback=handle_clinical_updates
    ))

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "05", "name": "Decision Support Agent"}

@app.get("/")
async def root():
    return {"agent": "05", "name": "Doctor Decision Support Agent", "status": "online"}

@app.get("/decision/{id}", response_model=ClinicalRecommendation)
async def get_decision(id: str):
    # Simulated request
    req = DecisionRequest(
        patient=PatientContext(patient_id=id, current_symptoms="Mild cough", triage_tier=3, risk_score=0.2),
        doctor=DoctorProfile(doctor_id="DR-101", specialty="GP")
    )
    return agent.provide_support(req)

@app.post("/decision/generate", response_model=ClinicalRecommendation)
async def generate_decision(req: DecisionRequest):
    try:
        result = agent.provide_support(req)
        bus.publish("decision_ready", result.model_dump())
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8005)
