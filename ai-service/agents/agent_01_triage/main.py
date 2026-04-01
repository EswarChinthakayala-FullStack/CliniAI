"""
Agent 01 — Symptom Triage  |  FastAPI Application
REST: POST /triage           → Direct synchronous triage call
REST: GET  /health           → Health probe
REST: GET  /triage/{id}      → Get result by triage_id (in-memory store)
Event Bus: triage_request    → Process async pipeline requests
"""
from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timezone

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus
from .models import PatientInput, TriageResult
from .triage_logic import SymptomTriageAgent

# ── Application ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="ClinicAI — Symptom Triage Agent (01)",
    version="3.0.0",
    description="Real-time clinical triage with multi-level LLM fallback and NEWS2 scoring.",
)
agent = SymptomTriageAgent()
bus   = EventBus()

# In-memory result cache (keyed by triage_id) for GET lookups
_result_cache: dict[str, dict] = {}


# ── Event Bus Callback ─────────────────────────────────────────────────────────

async def handle_triage_request(data: dict) -> None:
    """Pipeline callback: Receive triage_request from Orchestrator and process."""
    print(f"[Agent 01] Pipeline triage request for patient: {data.get('patient_id')}")
    try:
        patient_data = PatientInput(
            patient_id    = str(data.get("patient_id") or "Unknown"),
            symptom_text  = str(data.get("symptoms") or data.get("symptom_text", "No symptoms reported")),
            severity      = int(data.get("severity", 5)),
            duration_days = int(data.get("duration") or data.get("duration_days") or 1),
            age           = int(data.get("age", 35)),
            sex           = str(data.get("sex", "Unknown")),
            conditions    = [c for c in (data.get("conditions") or []) if c and c != "None"],
            medications   = [m for m in (data.get("medications") or []) if m and m != "None"],
        )
        result = agent.process(patient_data)
        payload = result.model_dump()
        _result_cache[result.triage_id] = payload
        bus.publish("triage_result", payload)
        print(f"[Agent 01] Triage complete → tier={result.urgency_tier} label={result.urgency_label}")
    except Exception as exc:
        import traceback
        print(f"[Agent 01] ERROR in pipeline callback: {exc}")
        traceback.print_exc()


# ── Startup ────────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def startup_event() -> None:
    print("[Agent 01] Starting up — subscribing to triage_request stream...")
    asyncio.create_task(bus.start_subscriber_task(
        stream_name   = "triage_request",
        group_name    = "triage_group",
        consumer_name = "agent_01",
        callback      = handle_triage_request,
    ))


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@app.get("/", summary="Agent info")
async def root():
    return {
        "agent"   : "01",
        "name"    : "Symptom Triage Agent",
        "version" : "3.0.0",
        "status"  : "online",
        "endpoints": {
            "POST /triage"       : "Submit symptoms for immediate triage",
            "GET  /triage/{id}"  : "Retrieve triage result by triage_id",
            "GET  /health"       : "Health probe",
        },
    }

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "01", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/triage", response_model=TriageResult, status_code=200,
          summary="Submit patient symptoms for immediate triage")
async def perform_triage(data: PatientInput):
    """
    Synchronous endpoint for immediate triage.
    Also publishes triage_result to the event bus to trigger downstream pipeline.
    """
    try:
        result  = agent.process(data)
        payload = result.model_dump()
        _result_cache[result.triage_id] = payload
        bus.publish("triage_result", payload)
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/triage/{triage_id}", summary="Get triage result by ID")
async def get_triage_result(triage_id: str):
    """Retrieve a previously computed triage result from the in-memory cache."""
    result = _result_cache.get(triage_id)
    if not result:
        raise HTTPException(status_code=404, detail=f"Triage result {triage_id} not found in cache.")
    return JSONResponse(content=result)


@app.get("/status/{patient_id}", summary="Get latest triage status for a patient")
async def get_patient_triage_status(patient_id: str):
    """Return the most recent triage from the in-memory cache for the given patient."""
    patient_results = [
        v for v in _result_cache.values()
        if v.get("patient_id") == patient_id
    ]
    if not patient_results:
        raise HTTPException(status_code=404, detail="No triage record found for this patient.")
    # Return most recent
    latest = sorted(patient_results, key=lambda x: x.get("timestamp", ""), reverse=True)[0]
    return JSONResponse(content=latest)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
