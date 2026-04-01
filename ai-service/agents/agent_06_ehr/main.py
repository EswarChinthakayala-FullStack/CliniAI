from fastapi import FastAPI, HTTPException, Request, Query, Body
from .models import EHRRecord, ClinicalSummary, AuditLogEntry
from .ehr_manager import EHRManager
from .notes_router import router as notes_router
import uvicorn
import asyncio
import sys
import os

# Add parent path for event_bus
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ClinicAI - Smart EHR Agent (06)")

# Add CORS middleware to allow requests from the frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Use wildcard for debugging
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def diagnostic_middleware(request: Request, call_next):
    origin = request.headers.get("origin")
    method = request.method
    path = request.url.path
    print(f"DEBUG: {method} {path} from origin {origin}")
    response = await call_next(request)
    if origin:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Access-Control-Allow-Methods"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "*"
    return response

manager = EHRManager()
bus = EventBus()
app.include_router(notes_router)

@app.options("/{path:path}")
async def options_handler(path: str):
    return {}

async def handle_ehr_event(data: dict, is_trigger: bool = True):
    """Callback for all events that update the EHR."""
    print(f"Agent 06 received clinical event: {data.get('type') or 'EHR_UPDATE'}")
    
    # In a real system, we'd find and update the record.
    # For now, we'll just log it and publish ehr_updated.
    patient_id = data.get("patient_id") or data.get("triage_id")
    if not patient_id or patient_id == "UNKNOWN":
        return
        
    print(f"Agent 06 updating EHR for patient: {patient_id}")
    
    # 📝 Persist events to note history for portal visibility
    event_type = data.get("type", "EHR_UPDATE")
    if event_type == "TRIAGE_RESULT":
        manager.write_note(patient_id, {
            "note_type": "Triage",
            "subjective": data.get("symptom_text", "Unknown Symptoms"),
            "assessment": f"Triage: {data.get('urgency_tier', 'Routine')} (AI)",
            "plan": data.get("recommended_action", "Pending clinician review"),
            "doctor_name": "ClinicAI Triage"
        }, accessed_by="system")
    elif event_type == "VITAL_ALERT":
        manager.write_note(patient_id, {
            "note_type": "Vital Check",
            "subjective": f"Automatic alert for {data.get('vital_name')}",
            "assessment": f"VITAL_ALERT: {data.get('vital_value')} {data.get('unit')} - Urgency {data.get('priority')}",
            "plan": "Urgent review required if priority > 1",
            "doctor_name": "ClinicAI Monitoring"
        }, accessed_by="system")

    # Publish to Event Bus
    if is_trigger:
        bus.publish("ehr_updated", {
                "patient_id": patient_id,
                "status": "UPDATED",
                "last_event": data
            })
        
    # 🧪 Shared Memory Pattern: Update Context
    context = bus.get_context(patient_id) or {"patient_id": patient_id}
    context["current_status"] = "RECORDS_SYNCED"
    context["last_updated"] = data.get("timestamp") or "Just Now"
    bus.set_context(patient_id, context)

@app.on_event("startup")
async def startup_event():
    # Helper wrappers
    async def on_trigger(data):
        await handle_ehr_event(data, is_trigger=True)
    async def on_silent(data):
        await handle_ehr_event(data, is_trigger=False)

    # Subscribe to multiple topics 
    # Only triage_result and vital_alert trigger downstream pipeline
    asyncio.create_task(bus.start_subscriber_task("triage_result", "ehr_group", "agent_06", on_trigger))
    asyncio.create_task(bus.start_subscriber_task("vital_alert", "ehr_group", "agent_06", on_trigger))
    
    # These just update EHR context silently
    asyncio.create_task(bus.start_subscriber_task("appointment_scheduled", "ehr_group", "agent_06", on_silent))
    asyncio.create_task(bus.start_subscriber_task("notification_sent", "ehr_group", "agent_06", on_silent))

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "06", "name": "EHR Scribe Agent"}

@app.get("/")
async def root():
    return {"agent": "06", "name": "Smart EHR Agent", "status": "online"}

@app.get("/patient/{id}/context", response_model=EHRRecord)
async def get_patient_context(id: str, requester: str = Query("ExternalAgent")):
    return await get_patient_record(id, requester)

@app.get("/patient/{id}/full")
async def get_patient_full(id: str, requester: str = Query("ExternalAgent")):
    try:
        record  = manager.get_record(id, requester)
        if not record:
            raise HTTPException(status_code=404, detail="Patient not found")
            
        summary = manager.generate_summary(id, requester)
        notes   = manager._latest_notes(id, n=20)
        vitals  = manager._latest_vitals(id)
        
        return {
            "record"     : record,
            "summary"    : summary.summary_text if summary else "No clinical summary available.",
            "history"    : notes,
            "vitals"     : vitals,
            "lab_results": record.lab_results if record else [],
        }
    except Exception as e:
        import traceback
        print(f"ERROR in get_patient_full: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/patient/{id}/note")
async def add_patient_note(id: str, note_data: dict = Body(...), requester: str = "ExternalAgent"):
    """
    POST /patient/{id}/note
    Accepts JSON body: {"note": "...", "type": "..."}
    """
    text = note_data.get("note_text") or note_data.get("note")
    ntype = note_data.get("note_type") or note_data.get("type", "Physician Note")
    
    if not text:
        raise HTTPException(status_code=400, detail="Note text ('note' or 'note_text') is required")
        
    result = manager.write_note(id, {
        "subjective": text, 
        "note_type": ntype,
        "assessment": f"{ntype} Entry"
    }, requester)
    return {
        "status": "success" if result else "error", 
        "patient_id": id, 
        "note_id": result if result else None,
        "id": result # Alias for compatibility
    }

@app.post("/patient/{id}/vitals")
async def add_patient_vitals(id: str, vitals: dict):
    bus.publish("vital_alert", {"patient_id": id, "vitals": vitals, "source": "EHR_MANUAL_ENTRY"})
    return {"status": "success", "patient_id": id, "vitals_recorded": vitals}

@app.get("/record/{patient_id}", response_model=EHRRecord)
async def get_patient_record(patient_id: str, requester: str = Query("ExternalAgent")):
    record = manager.get_record(patient_id, requester)
    if not record:
        raise HTTPException(status_code=404, detail="Patient not found")
    return record

@app.post("/record", response_model=dict)
async def update_patient_record(record: EHRRecord, requester: str = Query("ExternalAgent")):
    manager.update_record(record, requester)
    bus.publish("ehr_updated", {"patient_id": record.patient_id, "status": "MANUAL_UPDATE"})
    return {"status": "success", "message": f"Record for {record.patient_id} updated"}

@app.get("/summary/{patient_id}", response_model=ClinicalSummary)
async def get_patient_summary(patient_id: str, requester: str = Query("ExternalAgent")):
    summary = manager.generate_summary(patient_id, requester)
    if not summary:
        raise HTTPException(status_code=404, detail="Patient not found")
    return summary

@app.post("/narrative/single")
async def get_single_narrative(data: dict, requester: str = Query("ExternalAgent")):
    text = data.get("text")
    ntype = data.get("type", "Physician Note")
    nid = data.get("note_id")
    if not text:
        raise HTTPException(status_code=400, detail="Note text is required")
    narrative = manager.generate_single_narrative(text, ntype, note_id=nid, accessed_by=requester)
    return {"narrative": narrative}

@app.get("/narrative/{patient_id}")
async def get_patient_narrative(patient_id: str, requester: str = Query("ExternalAgent")):
    narrative = manager.generate_narrative(patient_id, requester)
    if not narrative:
        raise HTTPException(status_code=404, detail="Patient not found")
    return {"patient_id": patient_id, "narrative": narrative}

@app.get("/patient/{id}/notes")
async def get_patient_notes(id: str, requester: str = Query("ExternalAgent")):
    """Get all notes and triage history for a patient."""
    notes = manager._notes.get(id, [])
    return notes

@app.get("/patient/{id}/audit")
async def get_patient_audit(id: str, requester: str = Query("ExternalAgent")):
    """Get audit logs for a patient."""
    try:
        return manager.get_audit_log(id, requester, manager.AccessRole.ADMIN)
    except Exception as e:
        raise HTTPException(status_code=403, detail=str(e))

@app.get("/audit", response_model=list[AuditLogEntry])
async def get_audit_logs():
    return manager.audit_logs

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8006)
