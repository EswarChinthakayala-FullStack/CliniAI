"""
Agent 04 — Predictive Risk Analytics  |  FastAPI Application
REST: POST /risk/score       → Compute risk for given patient profile
REST: GET  /risk/{patient_id}→ Get risk assessment (with seeded profile)
REST: GET  /risk/{patient_id}/history → Trend history
Event Bus: vital_alert, ehr_updated → Trigger async risk scoring
"""
from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timezone

import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus
from .models import PatientProfile, RiskAssessment, Vitals, LabResult
from .risk_analyzer import RiskPredictor

# ── Application ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="ClinicAI — Predictive Risk Analytics Agent (04)",
    version="3.0.0",
    description="ML-driven patient deterioration, readmission and complication risk scoring.",
)
predictor = RiskPredictor()
bus       = EventBus()

# Risk history store (patient_id → list of assessments)
_risk_history: dict[str, list[dict]] = {}

DEFAULT_VITALS = Vitals(heart_rate=80, sys_bp=120, dia_bp=80, temp=37.0, spo2=98)
DEFAULT_LABS   = [LabResult(test_name="Glucose", value=110, unit="mg/dL", status="Normal")]


# ── Helpers ────────────────────────────────────────────────────────────────────

def _record_risk(patient_id: str, assessment: dict) -> None:
    if patient_id not in _risk_history:
        _risk_history[patient_id] = []
    _risk_history[patient_id].append({**assessment, "recorded_at": datetime.now(timezone.utc).isoformat()})
    _risk_history[patient_id] = _risk_history[patient_id][-50:]  # Keep last 50


def _build_profile_from_event(data: dict) -> PatientProfile:
    patient_id   = str(data.get("patient_id") or data.get("triage_id") or "Unknown")
    last_event   = data.get("last_event", {})
    comorbidities = data.get("comorbidities") or []
    if not comorbidities or comorbidities == ["None"]:
        comorbidities = []

    vitals_data = data.get("vitals")
    vitals = Vitals(**vitals_data) if vitals_data else DEFAULT_VITALS

    def safe_int(val, default):
        try:
            if val is None or val == "" or str(val).lower() == "none":
                return default
            return int(val)
        except (ValueError, TypeError):
            return default

    return PatientProfile(
        patient_id    = patient_id,
        age           = safe_int(data.get("age") or last_event.get("age"), 45),
        triage_tier   = safe_int(data.get("urgency_tier") or last_event.get("urgency_tier"), 3),
        triage_summary= str(data.get("triage_summary") or last_event.get("triage_summary") or ""),
        vitals        = vitals,
        recent_labs   = DEFAULT_LABS,
        comorbidities = comorbidities,
        medications   = data.get("medications") or [],
    )



# ── Event Bus Callbacks ─────────────────────────────────────────────────────────

async def handle_input_updates(data: dict) -> None:
    """Callback for vital_alert and ehr_updated events."""
    patient_id = data.get("patient_id") or data.get("triage_id")
    if not patient_id:
        return

    print(f"[Agent 04] Risk scoring triggered for patient: {patient_id}", flush=True)
    try:
        profile = _build_profile_from_event(data)
        
        # Offload heavy ML work to a thread to keep FastAPI responsive
        print(f"[Agent 04] Starting prediction pipeline for {patient_id}...", flush=True)
        try:
            # Use wait_for to enforce a hard timeout on the thread execution
            result = await asyncio.wait_for(
                asyncio.to_thread(predictor.predict, profile),
                timeout=35.0 # hard 35s limit
            )
        except asyncio.TimeoutError:
            print(f"[Agent 04] WARNING: Prediction timed out for {patient_id}. Using internal default scores.", flush=True)
            from .models import RiskAssessment
            result = RiskAssessment(
                patient_id=patient_id, risk_tier="MODERATE",
                deterioration_risk=0.5, readmission_risk=0.2, complication_risk=0.2,
                top_features=[{"feature": "System Timeout", "impact": 1.0}],
                summary="Predictive scoring bypassed due to processing timeout."
            )

        # Carry forward clinical context
        result.urgency_tier    = profile.triage_tier
        result.triage_summary  = profile.triage_summary

        print(f"[Agent 04] Prediction complete. Publishing to risk_score_updated...", flush=True)
        payload = result.model_dump()
        
        # Ensure triage_id is preserved for frontend session matching
        if data.get("triage_id"):
            payload["triage_id"] = data.get("triage_id")
        elif data.get("last_event", {}).get("triage_id"):
            payload["triage_id"] = data.get("last_event", {}).get("triage_id")
            
        _record_risk(patient_id, payload)
        bus.publish("risk_score_updated", payload)
        print(f"[Agent 04] DONE: risk_tier={result.risk_tier} det={result.deterioration_risk}", flush=True)
    except Exception as exc:
        import traceback
        print(f"[Agent 04] FATAL ERROR: {exc}", flush=True)
        traceback.print_exc()




# ── Startup ────────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def startup_event() -> None:
    print("[Agent 04] Starting up — subscribing to vital_alert and ehr_updated...")
    asyncio.create_task(bus.start_subscriber_task(
        stream_name="vital_alert", group_name="risk_group",
        consumer_name="agent_04", callback=handle_input_updates,
    ))
    asyncio.create_task(bus.start_subscriber_task(
        stream_name="ehr_updated", group_name="risk_group",
        consumer_name="agent_04", callback=handle_input_updates,
    ))


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@app.get("/", summary="Agent info")
async def root():
    return {
        "agent"  : "04",
        "name"   : "Predictive Risk Analytics Agent",
        "version": "3.0.0",
        "status" : "online",
        "endpoints": {
            "POST /risk/score"          : "Score risk for a patient profile",
            "GET  /risk/{patient_id}"   : "Get current risk for patient",
            "GET  /risk/{patient_id}/history": "Get risk history",
        },
    }

@app.get("/health", summary="Health probe")
async def health():
    return {"status": "healthy", "agent": "04", "patients_tracked": len(_risk_history),
            "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/risk/score", response_model=RiskAssessment, status_code=200,
          summary="Score risk for a complete patient profile")
async def score_risk(data: PatientProfile):
    """Full synchronous risk scoring endpoint with event bus publish."""
    try:
        result  = predictor.predict(data)
        payload = result.model_dump()
        _record_risk(data.patient_id, payload)
        bus.publish("risk_score_updated", payload)
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/risk/{patient_id}", response_model=RiskAssessment,
         summary="Get current risk assessment for a patient")
async def get_patient_risk(patient_id: str):
    """Returns the latest cached risk assessment, or computes a new one with a seeded profile."""
    history = _risk_history.get(patient_id)
    if history:
        return JSONResponse(content=history[-1])

    # Compute with minimal seeded profile
    profile = PatientProfile(patient_id=patient_id, age=45, comorbidities=[])
    result  = predictor.predict(profile)
    payload = result.model_dump()
    _record_risk(patient_id, payload)
    return result


@app.get("/risk/{patient_id}/history", summary="Get risk score history for a patient")
async def get_risk_history(patient_id: str, limit: int = 10):
    history = _risk_history.get(patient_id, [])
    return JSONResponse(content={
        "patient_id"    : patient_id,
        "risk_history"  : history[-limit:],
        "total_records" : len(history),
    })


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8004)
