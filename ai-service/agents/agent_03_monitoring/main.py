"""
Agent 03 — Continuous Monitoring  |  FastAPI Application
REST: POST /vitals/{patient_id}/ingest  → Ingest a new vitals reading
REST: GET  /vitals/{patient_id}/latest  → Get latest vitals status
REST: GET  /vitals/{patient_id}/history → Get vitals history
REST: GET  /alerts                       → Get all active alerts
Event Bus: vital_alert                   → Downstream agents notified
"""
from __future__ import annotations

import asyncio
import os
import sys
from datetime import datetime, timezone

import uvicorn
from fastapi import FastAPI, HTTPException, Body
from fastapi.responses import JSONResponse

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus
from .models import VitalReading, PatientVitalsStream, MonitoringAlert, MonitoringStatus
from .analyzer import VitalSignsAnalyzer

# ── Application ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="ClinicAI — Continuous Monitoring Agent (03)",
    version="3.0.0",
    description="Real-time vital signs monitoring with NEWS2 scoring, CUSUM alarm detection and deterioration alerts.",
)
analyzer = VitalSignsAnalyzer()
bus      = EventBus()

# In-memory storage for the demo
_patient_vitals: dict[str, list[dict]] = {}
_active_alerts:  dict[str, dict]       = {}
_latest_status:  dict[str, dict]       = {}


# ── Helpers ────────────────────────────────────────────────────────────────────

def _record_vitals(patient_id: str, vitals: dict) -> None:
    if patient_id not in _patient_vitals:
        _patient_vitals[patient_id] = []
    _patient_vitals[patient_id].append(vitals)
    # Keep only the last 100 readings
    _patient_vitals[patient_id] = _patient_vitals[patient_id][-100:]


# ── Startup ────────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def startup_event() -> None:
    print("[Agent 03] Starting up — Vital Signs Monitoring online")
    # Seed mock data for primary test user to prevent 404s on dashboard
    test_pid = "7df841eb-089f-4cda-ba13-1017787f2643"
    _record_vitals(test_pid, {
        "heart_rate": 72.0,
        "temperature": 36.6,
        "respiratory_rate": 16.0,
        "spo2": 98.0,
        "systolic_bp": 120.0,
        "diastolic_bp": 80.0,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    print(f"[Agent 03] Seeded baseline vitals for {test_pid}")


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@app.get("/", summary="Agent info")
async def root():
    return {
        "agent"  : "03",
        "name"   : "Continuous Monitoring Agent",
        "version": "3.0.0",
        "status" : "online",
        "endpoints": {
            "POST /vitals/{patient_id}/ingest" : "Ingest new vital reading",
            "GET  /vitals/{patient_id}/latest" : "Get latest monitoring status",
            "GET  /vitals/{patient_id}/history": "Get historical readings",
            "GET  /alerts"                     : "Get all active patient alerts",
        },
    }

@app.get("/health", summary="Health probe")
async def health():
    return {
        "status"   : "healthy",
        "agent"    : "03",
        "patients_monitored": len(_patient_vitals),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/vitals/{patient_id}/ingest", response_model=MonitoringStatus, status_code=200,
          summary="Ingest a new vital signs reading for a patient")
async def ingest_vitals(patient_id: str, data: VitalReading):
    """
    Accept a single vital reading, run analysis, and publish alert if needed.
    Returns the full MonitoringStatus with NEWS2 score and trend analysis.
    """
    try:
        stream = PatientVitalsStream(
            patient_id = patient_id,
            readings   = [data],
        )
        status = analyzer.analyze(stream)
        # Convert to JSON-safe dict (handling datetimes)
        import json
        payload = json.loads(status.model_dump_json())
        payload["patient_id"] = patient_id

        # Store raw vitals for history endpoint
        _record_vitals(patient_id, {
            **data.model_dump(),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })

        # Publish vital alert for ALL analyses (downstream agents use urgency to filter)
        bus.publish("vital_alert", {
            "patient_id"       : patient_id,
            "status"           : status.current_status,
            "news2_score"      : status.news2_score,
            "news2_escalation" : status.news2_escalation,
            "trend_summary"    : status.trend_analysis,
            "vitals"           : json.loads(data.model_dump_json()),
            "flagged_parameters": status.flagged_parameters,
            "timestamp"        : datetime.now(timezone.utc).isoformat(),
        })

        # If there's a high-urgency alert, also publish to emergency stream
        if status.news2_score >= 7 or status.current_status in ("CRITICAL", "HIGH_RISK"):
            alert_payload = {
                "patient_id"   : patient_id,
                "source_agent" : "03-Monitoring",
                "severity"     : "CRITICAL" if status.news2_score >= 7 else "URGENT",
                "event_details": f"NEWS2 score {status.news2_score} — {status.trend_analysis}",
                "news2_score"  : status.news2_score,
                "vitals"       : json.loads(data.model_dump_json()),
            }
            _active_alerts[patient_id] = alert_payload
            bus.publish("emergency_alert", alert_payload)

        _latest_status[patient_id] = payload
        return status
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/vitals/{patient_id}/latest", summary="Get latest monitoring status for a patient")
async def get_latest_vitals(patient_id: str):
    """Returns the most recent vitals and monitoring status for a patient."""
    history = _patient_vitals.get(patient_id, [])
    if not history:
        raise HTTPException(status_code=404, detail=f"No vitals on record for patient {patient_id}")
    latest_status = _latest_status.get(patient_id, {})
    return JSONResponse(content={
        "patient_id"    : patient_id,
        "latest_reading": history[-1],
        "reading_count" : len(history),
        "status"        : latest_status.get("current_status", "STABLE"),
        "news2_score"   : latest_status.get("news2_score", 0),
        "summary"       : latest_status.get("trend_analysis", ""),
        "timestamp"     : datetime.now(timezone.utc).isoformat(),
    })


@app.get("/vitals/{patient_id}/history", summary="Get vital signs history for a patient")
async def get_vitals_history(patient_id: str, limit: int = 20):
    """Returns the last N vital readings for trend analysis."""
    history = _patient_vitals.get(patient_id, [])
    return JSONResponse(content={
        "patient_id": patient_id,
        "readings"  : history[-limit:],
        "total"     : len(history),
    })


@app.get("/alerts", summary="Get all active clinical alerts")
async def get_all_alerts():
    """Returns all patients currently with active high-urgency alerts."""
    return JSONResponse(content={
        "active_alerts": list(_active_alerts.values()),
        "count"        : len(_active_alerts),
        "timestamp"    : datetime.now(timezone.utc).isoformat(),
    })


@app.get("/alerts/{patient_id}", summary="Get clinical alerts for a specific patient")
async def get_patient_alerts(patient_id: str):
    alert = _active_alerts.get(patient_id)
    if not alert:
        return JSONResponse(content={"patient_id": patient_id, "alert": None, "status": "clear"})
    return JSONResponse(content=alert)


@app.delete("/alerts/{patient_id}", summary="Clear alert for a patient")
async def clear_alert(patient_id: str):
    """Acknowledge and clear an active alert."""
    if patient_id in _active_alerts:
        del _active_alerts[patient_id]
    return {"status": "cleared", "patient_id": patient_id}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8003)
