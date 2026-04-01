import os
import sys
import uuid
import httpx
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from .models import SymptomSubmission, OrchestrationResponse
import uvicorn
import json
import asyncio
from typing import Dict, List, Any

# Add parent path for event_bus
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus

app = FastAPI(title="ClinicAI - Master Orchestrator (00)")
bus = EventBus()

# Agent URLs (assuming standard ports)
AGENT_01_URL = os.getenv("AGENT_01_URL", "http://localhost:8001")
AGENT_06_URL = os.getenv("AGENT_06_URL", "http://localhost:8006")
AGENT_08_URL = os.getenv("AGENT_08_URL", "http://localhost:8008")

# --- WebSocket Connection Management ---
class ConnectionManager:
    def __init__(self):
        # role -> {id -> [websockets]}
        self.active_connections: Dict[str, Dict[str, List[WebSocket]]] = {
            "patient": {},
            "doctor": {},
            "nurse": {}
        }

    async def connect(self, websocket: WebSocket, role: str, id: str):
        await websocket.accept()
        if id not in self.active_connections[role]:
            self.active_connections[role][id] = []
        self.active_connections[role][id].append(websocket)
        print(f"WS Connected: {role} {id}")

    def disconnect(self, websocket: WebSocket, role: str, id: str):
        if id in self.active_connections.get(role, {}):
            if websocket in self.active_connections[role][id]:
                self.active_connections[role][id].remove(websocket)
            if not self.active_connections[role][id]:
                del self.active_connections[role][id]
        print(f"WS Disconnected: {role} {id}")

    async def broadcast_to_role(self, message: dict, role: str):
        if role not in self.active_connections: return
        for id in list(self.active_connections[role].keys()):
            for connection in self.active_connections[role][id]:
                try:
                    await connection.send_json(message)
                except Exception:
                    pass # Ignore failed sends, they'll be cleaned up on disconnect

    async def send_to_user(self, message: dict, role: str, id: str):
        if role in self.active_connections and id in self.active_connections[role]:
            for connection in self.active_connections[role][id]:
                try:
                    await connection.send_json(message)
                except Exception:
                    pass

manager = ConnectionManager()

# --- Event Bus Integration for WS Broadcasts ---

async def handle_emergency_alert(data: dict):
    """Relay Agent 10 Emergency Alerts to ALL global doctors."""
    print("📢 Orchestrator broadcasting emergency alert to doctors...")
    await manager.broadcast_to_role({
        "type": "EMERGENCY_ALERT",
        "data": data,
        "timestamp": data.get("timestamp")
    }, "doctor")

async def handle_vital_alert(data: dict):
    """Relay Agent 03 Vital Alerts to relevant doctors/nurses."""
    print(f"💓 Orchestrator broadcasting vital alert for {data.get('patient_id')}...")
    # For demo, broadcast to all doctors and nurses
    await manager.broadcast_to_role({
        "type": "VITAL_ALERT",
        "data": data,
        "timestamp": data.get("timestamp")
    }, "doctor")
    await manager.broadcast_to_role({
        "type": "VITAL_ALERT",
        "data": data,
        "timestamp": data.get("timestamp")
    }, "nurse")

# 🕵️ Global Pipeline State for Watchdog
PIPELINE_WATCHDOGS: Dict[str, asyncio.Task] = {}

async def run_watchdog(patient_id: str, current_stream: str, fallback_payload: dict, timeout: int = 25):
    """Wait for an agent, then auto-fire fallback if it hangs."""
    try:
        await asyncio.sleep(timeout)
        print(f"⏰ WATCHDOG: Agent for {current_stream} is LAGGING. Auto-advancing with fallback for {patient_id}...", flush=True)
        bus.publish("orchestrator_update", {
            "patient_id": patient_id, "step": "WATCHDOG_RECOVERY",
            "message": f"Clinical Agent {current_stream} is slow. Using predictive fallback to maintain speed..."
        })
        # Publish fallback so next agent can move
        bus.publish(current_stream, fallback_payload)
    except asyncio.CancelledError:
        pass # Step finished normally

def start_watchdog(patient_id: str, stream: str, fallback: dict):
    if patient_id in PIPELINE_WATCHDOGS:
        PIPELINE_WATCHDOGS[patient_id].cancel()
    PIPELINE_WATCHDOGS[patient_id] = asyncio.create_task(run_watchdog(patient_id, stream, fallback))

@app.on_event("startup")
async def startup_event():
    # External Event Subscribers for Web Socket relay
    asyncio.create_task(bus.start_subscriber_task("emergency_alert", "orchestrator_ws_group", "agent_00", handle_emergency_alert))
    asyncio.create_task(bus.start_subscriber_task("vital_alert", "orchestrator_ws_group", "agent_00", handle_vital_alert))
    
    # --- PROACTIVE SEQUENTIAL ORCHESTRATION ---
    
    async def on_triage_done(data):
        pid = data.get("patient_id")
        print(f"✅ Triage (01) Done -> Triggering EHR (06) for {pid}", flush=True)
        # Note: Phase 1 (01) automatically leads to TriageRequest (which 06 sees), 
        # but we explicitly log it here.
        bus.publish("orchestrator_update", {
            "patient_id": pid, "step": "06_ACTIVE", "message": "Clinical data synchronization in progress..."
        })

    async def on_ehr_done(data):
        pid = data.get("patient_id")
        print(f"📊 EHR (06) Done -> Starting Risk (04) for {pid}", flush=True)
        bus.publish("orchestrator_update", {
            "patient_id": pid, "step": "04_ACTIVE", "message": "Running Predictive Risk Analytics..."
        })
        # 🛡️ Watchdog for Agent 04 (the most unstable)
        fallback = {
            "patient_id": pid, "risk_tier": "UNKNOWN", "deterioration_risk": 0.5,
            "readmission_risk": 0.1, "complication_risk": 0.1, "summary": "Predictive scoring fallback due to processing delay."
        }
        start_watchdog(pid, "risk_score_updated", fallback)

    async def on_risk_done(data):
        pid = data.get("patient_id")
        if pid in PIPELINE_WATCHDOGS: PIPELINE_WATCHDOGS[pid].cancel()
        print(f"💊 Risk (04) Done -> Starting Meds (07) for {pid}", flush=True)
        bus.publish("orchestrator_update", {
            "patient_id": pid, "step": "07_ACTIVE", "message": "Cross-referencing medication safety..."
        })

    async def on_meds_done(data):
        pid = data.get("patient_id")
        print(f"🧠 Meds (07) Done -> Starting Decision (05) for {pid}", flush=True)
        bus.publish("orchestrator_update", {
            "patient_id": pid, "step": "05_ACTIVE", "message": "Applying clinical guidelines and recommendations..."
        })

    async def on_decision_done(data):
        pid = data.get("patient_id")
        print(f"📅 Decision (05) Done -> Finalizing Appointment (02) for {pid}", flush=True)
        bus.publish("orchestrator_update", {
            "patient_id": pid, "step": "02_ACTIVE", "message": "Booking prioritized specialist appointment..."
        })

    # Wire up the clinical consensus chain
    asyncio.create_task(bus.start_subscriber_task("triage_result", "orch_chain", "orch_01", on_triage_done))
    asyncio.create_task(bus.start_subscriber_task("ehr_updated", "orch_chain", "orch_06", on_ehr_done))
    asyncio.create_task(bus.start_subscriber_task("risk_score_updated", "orch_chain", "orch_04", on_risk_done))
    asyncio.create_task(bus.start_subscriber_task("medication_ready", "orch_chain", "orch_07", on_meds_done))
    asyncio.create_task(bus.start_subscriber_task("decision_ready", "orch_chain", "orch_05", on_decision_done))

# ── Agent Health Monitoring ───────────────────────────────────────────────────

AGENT_NAMES = {
    0: "Master Orchestrator",
    1: "Identity Engine",
    2: "Triage Oracle",
    3: "Vital Guardian",
    4: "Risk Predictor",
    5: "Decision Hub",
    6: "EHR Scribe",
    7: "Pharmacy Node",
    8: "Genomic Lens",
    9: "Data Architect",
    10: "Emergency Dispatch",
    11: "Audit Sentinel",
    12: "Safety Shield"
}

@app.get("/agents/status")
async def get_all_agents_status():
    """
    Ping every agent in the cluster to identify:
    - Status (Online/Offline)
    - Latency (Response Time)
    - Version/Role
    """
    async with httpx.AsyncClient() as client:
        tasks = []
        for i in range(13): # 00 to 12
            port = 8000 + i
            url = f"http://127.0.0.1:{port}/health"
            tasks.append(client.get(url, timeout=3.0))
        
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        fleet_status = []
        for i, res in enumerate(results):
            agent_id = f"{i:02d}"
            name = AGENT_NAMES.get(i, f"Specialist Agent {agent_id}")
            
            if isinstance(res, httpx.Response):
                fleet_status.append({
                    "id": agent_id,
                    "name": name,
                    # Accept 404 as 'online' since it proves the agent server is up even if /health is missing
                    "status": "online" if res.status_code in (200, 404) else "error",
                    "latency": f"{int(res.elapsed.total_seconds()*1000)}ms",
                    "code": res.status_code
                })
            else:
                fleet_status.append({
                    "id": agent_id,
                    "name": name,
                    "status": "offline",
                    "latency": "∞",
                    "error": str(res)
                })
                
        return fleet_status

@app.get("/health")
async def health():
    return {"status": "online", "agent": "00", "role": "orchestrator"}

@app.post("/orchestrate", response_model=OrchestrationResponse)
async def orchestrate_pipeline(submission: SymptomSubmission):
    try:
        pipeline_id = str(uuid.uuid4())
        print(f"--- [MASTER ORCHESTRATOR] Initiating Sequential Pipeline {pipeline_id} ---", flush=True)
        
        # Dispatch Phase 1: Agent 01 (and 06 initial check)
        bus.publish("triage_request", {
            "pipeline_id": pipeline_id, "patient_id": submission.patient_id,
            "symptoms": submission.symptoms, "severity": submission.severity,
            "duration": submission.duration, "timestamp": submission.timestamp
        })
        
        bus.publish("orchestrator_update", {
            "patient_id": submission.patient_id,
            "step": "PIPELINE_INITIATED",
            "message": "Clinical Pipeline Dispatched. Commencing automated evaluation..."
        })

        return OrchestrationResponse(status="SUCCESS", pipeline_id=pipeline_id, message="Orchestration Started.")
    except Exception as e:
        import traceback
        print(f"!!! [ORCHESTRATOR ERROR] {e}", flush=True)
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)

