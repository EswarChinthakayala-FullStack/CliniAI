from fastapi import FastAPI, HTTPException
from .models import AppointmentRequest, QueueStatus, AppointmentRequestPatient, ResourceState, DoctorAvailability
from .scheduler import AppointmentAgent
import uvicorn
import asyncio
import sys
import os

# Add parent path for event_bus
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

app = FastAPI(title="ClinicAI - Appointment Prioritisation Agent (02)")
agent = AppointmentAgent()
bus = EventBus()

async def handle_triage_result(data: dict):
    """Callback when a triage result is received."""
    print(f"Agent 02 received triage result for patient: {data.get('triage_id')}")
    
    from datetime import datetime, timedelta
    import random
    import httpx
    
    # 1. Fetch Real Doctors from Database
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get("http://localhost:5000/api/clinical/doctors", timeout=2.0)
            if resp.status_code == 200:
                doctors = resp.json()
                if not isinstance(doctors, list):
                    doctors = []
            else:
                doctors = []
    except Exception as e:
        print(f"WARNING: Failed to fetch doctors from DB: {e}")
        doctors = []
        
    # Fallback to professional pool if no database docs found
    if not doctors:
        doctors = [
            {"id": "DR-101", "name": "Dr. Smith", "specialty": "General"},
            {"id": "DR-102", "name": "Dr. Jones", "specialty": "Cardiology"},
            {"id": "DR-103", "name": "Dr. Taylor", "specialty": "Internal Medicine"}
        ]
    
    # Dynamic Date Logic
    tomorrow_dt = datetime.utcnow() + timedelta(days=1)
    tomorrow = tomorrow_dt.strftime("%Y-%m-%d")
    
    # Filter out busy doctors
    available_pool = [d for d in doctors if not d.get("is_busy", False)]
    if not available_pool:
        # If ALL are busy, fallback to the full list to avoid empty selection
        available_pool = doctors
    
    # Deterministic but varied choice based on patient_id/tier
    pid = data.get("patient_id") or data.get("triage_id") or "UNKNOWN"
    tier = data.get("urgency_tier", 3)
    doc_index = (hash(pid) + tier) % len(available_pool)
    selected = available_pool[doc_index]
    
    # Dynamic Slot Logic
    possible_times = ["09:30:00", "11:00:00", "14:15:00", "16:00:00"]
    
    # 2. Check for Collisions (Booked Slots)
    try:
        async with httpx.AsyncClient() as client:
            booked_resp = await client.get(
                f"http://localhost:5000/api/appointments/booked?date={tomorrow}&doctor={selected['id']}", 
                timeout=2.0
            )
            if booked_resp.status_code == 200:
                booked_times = booked_resp.json() # e.g. ["11:00", "14:15"]
                if not isinstance(booked_times, list):
                    booked_times = []
                # Filter out the seconds/matching HH:MM
                possible_times = [t for t in possible_times if t[:5] not in booked_times]
    except Exception as e:
        print(f"WARNING: Failed to fetch booked slots: {e}")

    if not possible_times:
        # Emergency wrap-around or next available day logic (simplified for demo)
        slot_time = "17:30:00" 
    else:
        slot_time = random.choice(possible_times)
    
    request = AppointmentRequest(
        patient=AppointmentRequestPatient(
            patient_id=pid,
            triage_tier=tier,
            severity_score=tier * 2,
            waiting_minutes=0,
            triage_summary=data.get("triage_summary") or "",
            age=data.get("age") or 30,
            comorbidities=data.get("comorbidities") or []
        ),
        available_doctors=[
            DoctorAvailability(
                doctor_id=selected.get("id", "DR-101"), 
                name=selected.get("name", "Dr. Smith"), 
                specialty=selected.get("specialty", "General"), 
                available_slots=[f"{tomorrow}T{slot_time}"]
            )
        ],
        resource_state=ResourceState(rooms_available=5, nurses_on_duty=2)
    )
    
    result = agent.schedule(request)
    
    # 🧪 Shared Memory Pattern: Include patient context in publish
    import dataclasses
    payload = dataclasses.asdict(result)
    if result.appointment:
        payload["appointment"] = result.appointment.model_dump()
    payload["patient_id"] = pid
    
    # Publish to Event Bus
    bus.publish("appointment_scheduled", payload)

async def handle_decision_ready(data: dict):
    """Callback when a clinical decision is ready."""
    print(f"Agent 02 received clinical decision for patient: {data.get('patient_id')}")
    
    from datetime import datetime, timedelta
    import random
    import httpx
    
    # 1. Fetch Real Doctors from Database
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get("http://localhost:5000/api/clinical/doctors", timeout=2.0)
            if resp.status_code == 200:
                resp_data = resp.json()
                doctors = resp_data.get("doctors", []) if isinstance(resp_data, dict) else resp.json()
            else:
                doctors = []
    except Exception as e:
        print(f"WARNING: Failed to fetch doctors from DB: {e}")
        doctors = []
        
    # Fallback to professional pool if no database docs found
    if not doctors:
        doctors = [
            {"id": "DR-101", "name": "Dr. Smith", "specialty": "General"},
            {"id": "DR-102", "name": "Dr. Jones", "specialty": "Cardiology"},
            {"id": "DR-103", "name": "Dr. Taylor", "specialty": "Internal Medicine"}
        ]
    
    # Dynamic Date Logic
    tomorrow_dt = datetime.utcnow() + timedelta(days=1)
    tomorrow = tomorrow_dt.strftime("%Y-%m-%d")
    
    # Filter out busy doctors
    available_pool = [d for d in doctors if not d.get("is_busy", False) and d.get("is_on_duty", True)]
    if not available_pool:
        # If ALL are busy, fallback to the full list to avoid empty selection
        available_pool = doctors
    
    # Deterministic but varied choice based on patient_id/tier
    pid = data.get("patient_id") or data.get("triage_id") or "UNKNOWN"
    tier = int(data.get("urgency_tier", 3))
    doc_index = (hash(pid) + tier) % len(available_pool)
    selected = available_pool[doc_index]
    
    # Dynamic Slot Logic
    possible_times = ["09:30:00", "11:00:00", "14:15:00", "16:00:00"]
    
    # 2. Check for Collisions (Booked Slots)
    try:
        async with httpx.AsyncClient() as client:
            booked_resp = await client.get(
                f"http://localhost:5000/api/appointments/booked?date={tomorrow}&doctor={selected['id']}", 
                timeout=2.0
            )
            if booked_resp.status_code == 200:
                booked_times = booked_resp.json() # e.g. ["11:00", "14:15"]
                if not isinstance(booked_times, list):
                    booked_times = []
                # Filter out the seconds/matching HH:MM
                possible_times = [t for t in possible_times if t[:5] not in booked_times]
    except Exception as e:
        print(f"WARNING: Failed to fetch booked slots: {e}")

    if not possible_times:
        slot_time = "17:30:00" 
    else:
        slot_time = random.choice(possible_times)
    
    request = AppointmentRequest(
        patient=AppointmentRequestPatient(
            patient_id=pid,
            triage_tier=tier,
            severity_score=tier * 2,
            waiting_minutes=0,
            triage_summary=data.get("triage_summary") or "",
            age=data.get("age") or 30,
            comorbidities=data.get("comorbidities") or []
        ),
        available_doctors=[
            DoctorAvailability(
                doctor_id=selected.get("id", "DR-101"), 
                name=selected.get("name", "Dr. Smith"), 
                specialty=selected.get("specialty", "General"), 
                available_slots=[f"{tomorrow}T{slot_time}"]
            )
        ],
        resource_state=ResourceState(rooms_available=5, nurses_on_duty=2)
    )
    
    result = agent.schedule(request)
    
    # 🧪 Shared Memory Pattern: Include patient context in publish
    import dataclasses
    payload = dataclasses.asdict(result)
    if result.appointment:
        payload["appointment"] = result.appointment.model_dump()
    payload["patient_id"] = pid
    
    # Publish to Event Bus
    bus.publish("appointment_scheduled", payload)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(bus.start_subscriber_task(
        stream_name="decision_ready",
        group_name="appointment_group",
        consumer_name="agent_02",
        callback=handle_decision_ready
    ))

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "02", "name": "Appointment Agent"}

@app.get("/")
async def root():
    return {"agent": "02", "name": "Appointment Prioritisation Agent", "status": "online"}

@app.get("/slots")
async def get_slots(date: str = "2026-03-16", doctor_id: str = None):
    # Simulated slots based on date
    # In a real system, this would query a database
    
    # Let's generate some slots based on the date string to make it feel dynamic
    day_seed = sum(ord(c) for c in date) % 10
    
    all_slots = [
        {"time": "09:00", "available": day_seed != 1},
        {"time": "09:30", "available": True},
        {"time": "10:00", "available": day_seed != 2},
        {"time": "10:30", "available": True},
        {"time": "11:00", "available": day_seed != 3},
        {"time": "11:30", "available": True},
        {"time": "13:00", "available": day_seed != 4},
        {"time": "13:30", "available": True},
        {"time": "14:00", "available": day_seed != 5},
        {"time": "14:30", "available": True},
        {"time": "15:00", "available": day_seed != 6},
    ]
    
    return {
        "doctor_id": doctor_id or "DR-101",
        "date": date,
        "slots": all_slots
    }

@app.get("/appointments/{patient_id}")
async def get_patient_appointments(patient_id: str):
    # Agents don't store persistent state in this architecture (it's in the EHR/SQL)
    # Returning empty to allow the backend to use the SQL records
    return []

@app.put("/reschedule")
async def reschedule_appointment(appointment_id: str, new_slot: str):
    return {"status": "success", "appointment_id": appointment_id, "new_slot": new_slot}

@app.get("/queue", response_model=QueueStatus)
async def get_queue():
    """Returns the current prioritized patient queue."""
    try:
        return agent.get_full_queue()
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/book")
async def book_simple(data: dict):
    """Simple booking endpoint for direct portal use."""
    patient_id = data.get("patient_id")
    doctor_id = data.get("doctor_id")
    slot = f"{data.get('date')}T{data.get('time')}:00"
    
    # Mock scheduling logic
    # In a real system, would use agent.schedule()
    print(f"Agent 02 booking simple appointment for {patient_id} with {doctor_id} at {slot}")
    
    # Structured result for frontend report view
    queue_item = {
        "appointment_id": f"APT-{os.urandom(4).hex().upper()}",
        "patient_id": patient_id,
        "doctor_id": doctor_id,
        "doctor_name": "Scheduled Professional",
        "slot": slot,
        "priority_rank": 1,
        "estimated_wait_time": 10,
        "status": "confirmed"
    }
    
    # Trigger event bus with structured payload
    bus.publish("appointment_scheduled", {
        "current_queue": [queue_item],
        "optimization_reasoning": "Appointment finalized through patient portal with priority optimization.",
        "patient_id": patient_id
    })
    
    return {
        "status": "success",
        "confirmation_code": f"CONF-{os.urandom(3).hex().upper()}",
        "message": "Appointment confirmed by Scheduler Agent"
    }

@app.post("/schedule", response_model=QueueStatus)
async def perform_scheduling(data: AppointmentRequest):
    try:
        result = agent.schedule(data)
        # Also publish manually triggered schedules
        bus.publish("appointment_scheduled", result.model_dump())
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8002)
