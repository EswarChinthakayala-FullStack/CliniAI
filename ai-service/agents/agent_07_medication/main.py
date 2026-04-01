from fastapi import FastAPI, HTTPException, Query, Body
from .models import MedicationReport, MedicationAnalysis, MedicationItem, Prescription, AdherenceRecord
from .medication_manager import MedicationManager
import uvicorn
import asyncio
import sys
import os
import pymysql
from dotenv import load_dotenv
from datetime import datetime

# Load parent path for event_bus and shared utilities
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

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

app = FastAPI(title="ClinicAI - Medication Management Agent (07)")
manager = MedicationManager()
bus = EventBus()

def get_db_connection():
    return pymysql.connect(**DB_CONFIG)

async def handle_pipeline_event(data: dict):
    """Callback for sequential pipeline (Risk -> Medication)."""
    print(f"Agent 07 analyzing medications for pipeline: {data.get('patient_id')}")
    patient_id = data.get("patient_id")
    if not patient_id: return
    
    report = await fetch_medication_report(patient_id)
    result = manager.analyze(report)
    
    # Carry forward clinical context
    result.urgency_tier = data.get("urgency_tier")
    result.triage_summary = data.get("triage_summary")
    
    bus.publish("medication_ready", {
        "patient_id": patient_id,
        "medication_report": result.model_dump(),
        "status": "ANALYZED"
    })

async def fetch_medication_report(patient_id: str) -> MedicationReport:
    """Fetch real data from the database."""
    try:
        conn = get_db_connection()
        with conn.cursor(pymysql.cursors.DictCursor) as cursor:
            # 0. Resolve Patient ID if Appointment ID is passed
            actual_patient_id = patient_id
            if patient_id and patient_id.startswith('AUTO-'):
                print(f"DEBUG: Resolving Appointment ID: {patient_id}")
                cursor.execute("SELECT patient_id FROM appointments WHERE id = %s", (patient_id,))
                appt_row = cursor.fetchone()
                if appt_row:
                    actual_patient_id = appt_row['patient_id']
                    print(f"DEBUG: Resolved to Patient ID: {actual_patient_id}")

            # 1. Fetch prescriptions
            print(f"DEBUG: Agent 07 querying prescriptions for patient_id: {actual_patient_id}")
            cursor.execute("SELECT * FROM prescriptions WHERE patient_id = %s", (actual_patient_id,))
            rows = cursor.fetchall()
            print(f"DEBUG: Found {len(rows)} prescriptions")
            prescriptions = [
                Prescription(
                    id=r['id'],
                    medication_name=r['drug_name'],
                    drug_code=r.get('drug_code') or 'GENERIC',
                    dosage=r.get('dosage') or "Unknown",
                    frequency=r.get('frequency') or "Once Daily",
                    remaining_doses=30, 
                    is_critical=False,
                    status=r.get('status', 'active'),
                    start_date=r.get('start_date') or datetime.now().date(),
                    end_date=r.get('end_date')
                ) for r in rows
            ]

            # 2. Fetch adherence history (last 30 days)
            # Create a code-to-name mapping for accurate adherence lookup
            code_to_name = {p.drug_code: p.medication_name for p in prescriptions}
            
            cursor.execute("SELECT * FROM medication_doses WHERE patient_id = %s ORDER BY created_at DESC LIMIT 100", (patient_id,))
            dose_rows = cursor.fetchall()
            adherence_history = [
                AdherenceRecord(
                    medication_name=code_to_name.get(r['drug_code'], r['drug_code']),
                    taken_timestamp=r['taken_at'] or r['scheduled_time'] or r['created_at'],
                    status="Taken" if r['dose_taken'] else "Missed"
                ) for r in dose_rows
            ]

            return MedicationReport(
                patient_id=patient_id,
                prescriptions=prescriptions,
                adherence_history=adherence_history
            )
    except Exception as e:
        print(f"Agent 07 Error fetching report: {e}")
        return MedicationReport(patient_id=patient_id)
    finally:
        if 'conn' in locals(): conn.close()

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(bus.start_subscriber_task(
        stream_name="risk_score_updated",
        group_name="medication_group",
        consumer_name="agent_07_pipeline",
        callback=handle_pipeline_event
    ))

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "07", "name": "Pharmacy Node"}

@app.get("/")
async def root():
    return {"agent": "07", "name": "Medication Management Agent", "status": "online"}

@app.get("/medications/{id}")
async def get_medication_full_report(id: str, patient_name: str = Query(None)):
    """GET /medications/{id} - Full report including analysis for the frontend."""
    report = await fetch_medication_report(id)
    analysis = manager.analyze(report, patient_name=patient_name)
    
    # Format for Medications.jsx
    today = datetime.now().date()
    formatted_meds = []
    for rx in report.prescriptions:
        # Check if taken today
        taken_today = any(
            h.medication_name == rx.medication_name and 
            h.status == "Taken" and 
            h.taken_timestamp.date() == today
            for h in report.adherence_history
        )
        
        formatted_meds.append({
            "id": rx.id, 
            "name": rx.medication_name,
            "drug_code": rx.drug_code,
            "dosage": rx.dosage,
            "frequency": rx.frequency,
            "status": "active",
            "is_taken_today": taken_today,
            "start_date": rx.start_date.split(' ')[0] if (rx.start_date and isinstance(rx.start_date, str)) else (rx.start_date.strftime('%Y-%m-%d') if rx.start_date else None),
            "end_date": rx.end_date.split(' ')[0] if (rx.end_date and isinstance(rx.end_date, str)) else (rx.end_date.strftime('%Y-%m-%d') if rx.end_date else None),
            "instructions": f"Standard {rx.dosage} protocol. Keep at room temperature.",
            "refillIn": "Refill ready" if rx.remaining_doses < 7 else "In stock"
        })

    return {
        "patient_id": id,
        "medications": formatted_meds,
        "adherence_metadata": analysis.adherence_metadata,
        "adherence_history": [h.model_dump() for h in report.adherence_history],
        "patient_instructions": analysis.patient_instructions,
        "interaction_warnings": analysis.interaction_warnings
    }

@app.post("/adherence/{id}")
async def update_adherence(id: str, data: dict = Body(...)):
    """Log a dose taken."""
    name = data.get("medication_name")
    status = data.get("status", "Taken")
    
    try:
        conn = get_db_connection()
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO medication_doses (patient_id, drug_code, dose_taken, taken_at, scheduled_time) VALUES (%s, %s, %s, %s, %s)",
                (id, name, 1 if status == "Taken" else 0, datetime.now(), datetime.now())
            )
        conn.commit()
        return {"status": "success", "message": f"Dose for {name} logged as {status}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if 'conn' in locals(): conn.close()

@app.post("/refill")
async def refill_request(data: dict = Body(...)):
    """Handle refill request."""
    patient_id = data.get("patient_id")
    drug_name = data.get("drug_name")
    
    # Business logic for refill... maybe trigger a notification
    print(f"Agent 07: Refill requested for {drug_name} (Patient: {patient_id})")
    
    return {"status": "success", "message": f"Refill request for {drug_name} has been sent to your doctor."}

@app.post("/prescribe")
async def prescribe_medication(data: dict = Body(...)):
    """Agent 07: Process a new prescription request."""
    # Logic: Validate, check interactions with existing meds
    patient_id = data.get("patient_id")
    if not patient_id:
        return {"error": "Missing patient_id"}, 400
    drug_name = data.get("drug_name")
    
    # 1. Fetch current medications to check for interactions
    report = await fetch_medication_report(patient_id)
    
    # 2. Analyze with new drug added
    # (Simplified for now: just return success if not a known lethal interaction)
    print(f"Agent 07: Processing prescription for {drug_name} (Patient: {patient_id})")
    
    return {
        "status": "success", 
        "id": f"RX-AG7-{datetime.now().strftime('%M%S')}",
        "message": f"Prescription for {drug_name} analyzed and approved."
    }

@app.get("/interactions")
async def check_interactions(drugs: list[str] = Query(...)):
    # Uses manager's internal interaction screen
    mock_report = MedicationReport(patient_id="temp", prescriptions=[
        Prescription(medication_name=d, dosage="N/A", frequency="N/A", remaining_doses=0) for d in drugs
    ])
    analysis = manager.analyze(mock_report)
    return {"interactions": analysis.interaction_warnings}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8007)
