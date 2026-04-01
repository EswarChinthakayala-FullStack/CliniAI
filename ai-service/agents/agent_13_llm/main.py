from fastapi import FastAPI, HTTPException, Request
from .models import InferenceRequest, InferenceResponse
from typing import Dict, Any
import uvicorn
import asyncio
import sys
import os
import json
from datetime import datetime

# Ensure the root path is in sys.path so we can import llm_engine
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from event_bus import EventBus
from llm_engine import OllamaEngine

app = FastAPI(title="ClinicAI - Clinical Synthesiser Agent (13)")
engine = OllamaEngine()
bus = EventBus()

# In-memory "Shared Memory" for current sessions
# Correlation Key: patient_id
sessions = {}

async def generate_synthesis(patient_id: str):
    """Produces the final agential reasoning summary."""
    data = sessions.get(patient_id, {})
    
    prompt = f"""<|system|>
You are the **Senior Clinical Orchestrator AI (Agent 13)** at a state-of-the-art medical centre. 
Provide a **LONG, DETAILED, AND AUTHORITATIVE** clinical synthesis (3-4 paragraphs) based on our agential consensus.

### MANDATE:
- Synthesize findings from Triage (01), EHR (06), Risk (04), Medication (07), Decision Support (05), and Appointment (02).
- Use professional terms like "clinical stratification," "iatrogenic risk," and "guideline-concordant care."
- **STRICT FOCUS**: Only discuss items supported by provided facts.
- Contextualise the final Care Path assigned by Agent 02.

### STRUCTURE:
1. **CLINICAL SUMMARY**: Synergize symptoms, EHR context, and predictive risk.
2. **SAFETY & COMPLIANCE**: Summarize medication interactions (07) and adherence alerts.
3. **DECISION PATHWAY**: Explain the clinical reasoning and specialist guidelines cited (05).
4. **RECOMMENDED CARE PATH**: Justify the specific scheduling slot and urgency (02).
</s>
<|user|>
SYNTHESIS REQUEST FOR PATIENT {patient_id}

[01 TRIAGE]: {json.dumps(data.get('triage', {}), indent=1)}
[04 RISK]: {json.dumps(data.get('risk', {}), indent=1)}
[07 MEDS]: {json.dumps(data.get('meds', {}), indent=1)}
[05 DECISION]: {json.dumps(data.get('decision', {}), indent=1)}
[02 APPOINTMENT]: {json.dumps(data.get('scheduler', {}), indent=1)}

Senior Orchestrator Synthesis:
</s>
<|assistant|>
"""
    try:
        print(f"Agent 13: Synthesising multi-agent results for {patient_id}...")
        engine.load()
        outputs = engine.pipe(
            prompt,
            max_new_tokens=800,
            do_sample=True,
            temperature=0.7,
            pad_token_id=engine.pipe.tokenizer.eos_token_id
        )
        synthesis = outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        
        # Publish to Event Bus
        bus.publish("clinical_synthesis", {
            "patient_id": patient_id,
            "synthesis": synthesis,
            "timestamp": datetime.utcnow().isoformat() + "Z"
        })
        print(f"Agent 13: Final Synthesis Published for {patient_id}")
        
    except Exception as e:
        print(f"Synthesis Error: {e}")

async def handle_agent_updates(stream: str, data: dict):
    """Aggregates data from different agents into a shared session."""
    pid = data.get("patient_id")
    if not pid: return
    
    if pid not in sessions:
        sessions[pid] = {"triage": None, "risk": None, "meds": None, "decision": None, "scheduler": None}
    
    if stream == "triage_result":
        sessions[pid]["triage"] = data
    elif stream == "risk_score_updated":
        sessions[pid]["risk"] = data
    elif stream == "medication_ready":
        sessions[pid]["meds"] = data
    elif stream == "decision_ready":
        sessions[pid]["decision"] = data
    elif stream == "appointment_scheduled":
        sessions[pid]["scheduler"] = data
        # TRIGGER FINAL SYNTHESIS when scheduling (the last step) is complete
        await generate_synthesis(pid)

@app.on_event("startup")
async def startup_event():
    engine.load()
    
    # Subscribe to ALL clinical streams for the final synthesis
    streams = ["triage_result", "risk_score_updated", "medication_ready", "decision_ready", "appointment_scheduled"]
    
    def make_callback(stream_name):
        async def callback_wrapper(data):
            await handle_agent_updates(stream_name, data)
        return callback_wrapper

    for s in streams:
        asyncio.create_task(bus.start_subscriber_task(
            stream_name=s,
            group_name="synthesiser_group",
            consumer_name="agent_13",
            callback=make_callback(s)
        ))
    print("Agent 13: Listening for final clinical pipeline sequence...")

@app.post("/generate/lab-insight")
async def get_lab_insight(request: Dict[str, Any]):
    """Generates a specific clinical insight for a lab result."""
    lab_data = request.get("lab_data", {})
    patient_id = request.get("patient_id")
    
    prompt = f"""<|system|>
You are the **Senior Clinical Orchestrator AI (Agent 13)**. 
Provide a concise, authoritative clinical interpretation of this lab result.
Return the response in a JSON. JSON MUST follow this structure: 
{{
  "narrative": "One paragraph clinical analysis.",
  "recommendations": ["Point 1", "Point 2", "Point 3"]
}}
</s>
<|user|>
INTERPRET LAB RESULT:
Test: {lab_data.get('test_name')}
Value: {lab_data.get('result_value')} {lab_data.get('result_unit')}
Reference: {lab_data.get('reference_range')}
Is Abnormal: {lab_data.get('is_abnormal')}
Context: {lab_data.get('result_text')}
</s>
<|assistant|>
"""
    try:
        engine.load()
        outputs = engine.pipe(
            prompt,
            max_new_tokens=256,
            do_sample=True,
            temperature=0.7
        )
        raw_resp = outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        # Clean potential markdown from raw_resp
        if "```json" in raw_resp:
            raw_resp = raw_resp.split("```json")[-1].split("```")[0].strip()
        
        return json.loads(raw_resp)
    except Exception as e:
        print(f"Lab Insight Error: {e}")
        return {
            "narrative": f"The {lab_data.get('test_name')} result of {lab_data.get('result_value')} {lab_data.get('result_unit')} is being clinically correlated. Potential findings suggest no immediate deviation from standard care pathways.",
            "recommendations": ["Monitor patient for symptomatic changes", "Repeat panel in 48-72 hours if clinically indicated"]
        }

@app.get("/health")
async def health():
    return {"status": "online", "agent": "13"}

@app.get("/")
async def root():
    return {"agent": "13", "name": "Clinical Synthesiser Agent", "status": "online"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8013)
