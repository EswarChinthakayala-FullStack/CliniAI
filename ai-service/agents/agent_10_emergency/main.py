from fastapi import FastAPI, HTTPException
from .models import EmergencyEvent, AlertNotification
from .coordinator import AlertCoordinator
import uvicorn
import asyncio
import sys
import os

# Add parent path for event_bus
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

app = FastAPI(title="ClinicAI - Emergency Alert Agent (10)")
coordinator = AlertCoordinator()
bus = EventBus()

@app.on_event("startup")
async def startup_event():
    # Warm up LLM
    print("Warming up Agent-10 AI Dispatch Engine...")
    coordinator._ensure_llm_loaded()
    
    # Sequential Pipeline Subscriber: High Priority Alerts
    # Agent 10 listens for Critical/High urgency from any stage
    topics = ["triage_result", "vital_alert", "emergency_alert"]
    for topic in topics:
        asyncio.create_task(bus.start_subscriber_task(
            stream_name=topic,
            group_name="emergency_group",
            consumer_name="agent_10",
            callback=handle_high_priority_event
        ))

async def handle_high_priority_event(data: dict):
    """Callback for clinical alerts across the pipeline."""
    severity = data.get("severity", "").upper()
    urgency = data.get("urgency_tier", 3)
    
    # Determine if Agent-10 should take control (Stage 10 dispatch)
    if severity == "CRITICAL" or urgency <= 1:
        print(f"EMERGENCY [Agent-10] EMERGENCY DETECTED: {data.get('patient_id')}")
        event = EmergencyEvent(
            patient_id=data.get("patient_id") or data.get("triage_id", "UNKNOWN"),
            source_agent=data.get("source") or data.get("source_agent", "Clinical Pipeline"),
            severity=severity or "HIGH",
            event_details=data.get("details") or data.get("event_details") or data.get("triage_summary") or "Acute clinical deterioration noted."
        )

        notification = coordinator.process_emergency(event)
        
        # Publish to Event Bus for real-time dashboards
        bus.publish("emergency_alert", notification.model_dump())
        
        # Scenario: Start escalation monitor if not resolved within SLA
        asyncio.create_task(monitor_sla(notification.notification_id, notification.sla_minutes))

async def monitor_sla(notification_id: str, sla_minutes: int):
    """Scenario 2.3: Automatic escalation if SLA is breached."""
    await asyncio.sleep(sla_minutes * 60)
    record = coordinator._alert_store.get(notification_id)
    if record and record.status == "pending":
        coordinator.escalate(notification_id, f"SLA breach: No acknowledgement within {sla_minutes} min")
        bus.publish("emergency_escalation", {
            "notification_id": notification_id,
            "status": "ESCALATED",
            "reason": "SLA_BREACH"
        })

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "10", "name": "Emergency Dispatcher Node"}

@app.get("/")
async def root():
    return {"agent": "10", "name": "Clinical Dispatcher", "status": "online", "active_alerts": len(coordinator._alert_store)}

@app.post("/trigger", response_model=AlertNotification)
async def trigger_alert(event: EmergencyEvent):
    try:
        notification = coordinator.process_emergency(event)
        bus.publish("emergency_alert", notification.model_dump())
        return notification
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/acknowledge/{id}")
async def acknowledge_alert(id: str, physician: str = "Dr. OnCall"):
    success = coordinator.acknowledge(id, physician)
    if not success:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"status": "success", "id": id}

@app.post("/resolve/{id}")
async def resolve_alert(id: str, physician: str = "Dr. OnCall", outcome: str = "Stabilized"):
    success = coordinator.resolve(id, physician, outcome)
    if not success:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"status": "success", "id": id}

@app.get("/alerts")
async def get_alerts(severity: str = None):
    sev = severity.lower() if severity else None
    return [r.notification for r in coordinator.get_active_alerts(sev)]

@app.get("/audit/{id}")
async def get_audit(id: str):
    return coordinator.get_audit_trail(id)

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8010)
