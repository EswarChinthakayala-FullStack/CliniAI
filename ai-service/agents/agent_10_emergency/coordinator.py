"""
Agent-10: Clinical Dispatcher — Emergency Alert Coordination Engine
Processes real-time clinical emergencies, generates severity-tiered notifications,
routes alerts to appropriate care team members, and tracks escalation state.
"""

from __future__ import annotations

import logging
import os
import re
import sys
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from .models import AlertNotification, EmergencyEvent

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Enums & Constants
# ─────────────────────────────────────────────────────────────────────────────

class SeverityLevel(str, Enum):
    CRITICAL  = "critical"   # Immediate life threat — CODE RED
    HIGH      = "high"       # Urgent, within minutes
    MODERATE  = "moderate"   # Urgent, within 30 min
    LOW       = "low"        # Non-urgent, routine escalation


class AlertStatus(str, Enum):
    PENDING       = "pending"
    ACKNOWLEDGED  = "acknowledged"
    ESCALATED     = "escalated"
    RESOLVED      = "resolved"


class RoutingChannel(str, Enum):
    PAGER    = "pager"
    SMS      = "sms"
    APP_PUSH = "app_push"
    EMAIL    = "email"
    PA_SYSTEM = "pa_system"   # Critical only


# Severity → routing channels (priority order)
ROUTING_MAP: dict[SeverityLevel, list[RoutingChannel]] = {
    SeverityLevel.CRITICAL:  [RoutingChannel.PA_SYSTEM, RoutingChannel.PAGER, RoutingChannel.APP_PUSH],
    SeverityLevel.HIGH:      [RoutingChannel.PAGER,     RoutingChannel.APP_PUSH, RoutingChannel.SMS],
    SeverityLevel.MODERATE:  [RoutingChannel.APP_PUSH,  RoutingChannel.SMS],
    SeverityLevel.LOW:       [RoutingChannel.APP_PUSH,  RoutingChannel.EMAIL],
}

# Severity → SLA in minutes (time to first response target)
SLA_MINUTES: dict[SeverityLevel, int] = {
    SeverityLevel.CRITICAL:  2,
    SeverityLevel.HIGH:      10,
    SeverityLevel.MODERATE:  30,
    SeverityLevel.LOW:       120,
}

# Severity → response team roles
RESPONSE_TEAMS: dict[SeverityLevel, list[str]] = {
    SeverityLevel.CRITICAL:  ["attending_physician", "rapid_response_team", "charge_nurse"],
    SeverityLevel.HIGH:      ["attending_physician", "charge_nurse"],
    SeverityLevel.MODERATE:  ["attending_physician", "bedside_nurse"],
    SeverityLevel.LOW:       ["bedside_nurse"],
}

LLM_MAX_TOKENS     = 450
LLM_TEMPERATURE    = 0.2   # low for deterministic clinical output
LLM_TOP_P          = 0.85
LLM_REP_PENALTY    = 1.1


# ─────────────────────────────────────────────────────────────────────────────
# Internal Data Structures
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class ParsedAlertContent:
    """Structured output from LLM parser."""
    physician_message:  str
    patient_message:    str
    priority_actions:   list[str]
    triage_code:        str = ""
    escalation_note:    str = ""


@dataclass
class AlertRecord:
    """Full lifecycle record stored in the coordinator's state."""
    notification:       AlertNotification
    event:              EmergencyEvent
    severity_level:     SeverityLevel
    routing_channels:   list[RoutingChannel]
    response_team:      list[str]
    sla_minutes:        int
    status:             AlertStatus       = AlertStatus.PENDING
    created_at:         datetime          = field(default_factory=lambda: datetime.now(timezone.utc))
    acknowledged_at:    datetime | None   = None
    escalation_count:   int               = 0
    audit_trail:        list[str]         = field(default_factory=list)


# ─────────────────────────────────────────────────────────────────────────────
# Heuristic Triage Pre-classifier
# ─────────────────────────────────────────────────────────────────────────────

# Keyword sets for pre-LLM severity classification
_CRITICAL_KEYWORDS = frozenset({
    "cardiac arrest", "code blue", "anaphylaxis", "respiratory failure",
    "unconscious", "unresponsive", "spo2 < 85", "asystole", "vf", "vt",
    "massive haemorrhage", "stroke", "septic shock", "trauma",
})
_HIGH_KEYWORDS = frozenset({
    "chest pain", "troponin", "tachycardia", "bradycardia", "hypotension",
    "hypoglycaemia", "altered consciousness", "seizure", "dyspnoea",
    "acute abdomen", "pulmonary embolism",
})
_MODERATE_KEYWORDS = frozenset({
    "hypertension", "atrial fibrillation", "pain 7", "pain 8", "pain 9",
    "acute kidney", "electrolyte", "fever", "infection",
})


def classify_severity(event: EmergencyEvent) -> SeverityLevel:
    """
    Fast heuristic classification before LLM call.
    Falls back to the event's own severity field if no keyword matches.
    """
    text = (event.event_details + " " + event.severity).lower()

    if any(kw in text for kw in _CRITICAL_KEYWORDS) or event.severity.lower() == "critical":
        return SeverityLevel.CRITICAL
    if any(kw in text for kw in _HIGH_KEYWORDS) or event.severity.lower() in ("high", "urgent"):
        return SeverityLevel.HIGH
    if any(kw in text for kw in _MODERATE_KEYWORDS) or event.severity.lower() == "moderate":
        return SeverityLevel.MODERATE
    return SeverityLevel.LOW


# ─────────────────────────────────────────────────────────────────────────────
# Agent-10: Clinical Dispatcher
# ─────────────────────────────────────────────────────────────────────────────

class AlertCoordinator:
    """
    Agent-10 Clinical Dispatcher.

    Pipeline:
        1. Pre-classify severity with heuristic keyword engine
        2. Build a structured, severity-aware LLM prompt
        3. Invoke LLM with deterministic settings
        4. Parse LLM output using multi-strategy extraction
        5. Assemble AlertNotification with full metadata
        6. Persist AlertRecord with routing channels, SLA, and audit trail
        7. Simulate multi-channel routing dispatch
    """

    def __init__(self) -> None:
        self.llm = OllamaEngine()
        self._llm_loaded: bool = False
        self._alert_store: dict[str, AlertRecord] = {}

    # ── Public API ────────────────────────────────────────────────────────────

    def process_emergency(self, event: EmergencyEvent) -> AlertNotification:
        """
        Main entry point. Process an emergency event and return a
        fully populated AlertNotification.
        """
        alert_id = str(uuid.uuid4())
        logger.info("[Agent-10] Processing emergency %s for patient %s (severity: %s)",
                    alert_id, event.patient_id, event.severity)

        # Stage 1: Severity classification
        severity = classify_severity(event)

        # Stage 2–4: LLM generation + parsing
        content = self._generate_alert_content(event, severity)

        # Stage 5: Build notification
        notification = AlertNotification(
            notification_id   = alert_id,
            patient_id        = event.patient_id,
            physician_message = content.physician_message,
            patient_message   = content.patient_message,
            priority_actions  = content.priority_actions,
            severity          = severity.value,
            triage_code       = content.triage_code,
            escalation_note   = content.escalation_note,
            sla_minutes       = SLA_MINUTES[severity],
            response_team     = RESPONSE_TEAMS[severity],
            routing_channels  = [ch.value for ch in ROUTING_MAP[severity]],
            created_at        = datetime.now(timezone.utc).isoformat(),
        )

        # Stage 6: Persist record with full audit trail
        record = AlertRecord(
            notification     = notification,
            event            = event,
            severity_level   = severity,
            routing_channels = ROUTING_MAP[severity],
            response_team    = RESPONSE_TEAMS[severity],
            sla_minutes      = SLA_MINUTES[severity],
        )
        record.audit_trail.append(
            f"{record.created_at.isoformat()} — Alert created [{severity.value}]"
        )
        self._alert_store[alert_id] = record

        # Stage 7: Dispatch simulation
        self._dispatch(record)

        return notification

    def acknowledge(self, notification_id: str, acknowledged_by: str) -> bool:
        """Mark an alert as acknowledged and log to the audit trail."""
        record = self._alert_store.get(notification_id)
        if not record:
            logger.warning("[Agent-10] Acknowledge failed — unknown ID: %s", notification_id)
            return False
        record.status           = AlertStatus.ACKNOWLEDGED
        record.acknowledged_at  = datetime.now(timezone.utc)
        record.audit_trail.append(
            f"{record.acknowledged_at.isoformat()} — Acknowledged by {acknowledged_by}"
        )
        logger.info("[Agent-10] Alert %s acknowledged by %s", notification_id, acknowledged_by)
        return True

    def escalate(self, notification_id: str, reason: str) -> bool:
        """Escalate an unacknowledged alert and re-dispatch at next severity tier."""
        record = self._alert_store.get(notification_id)
        if not record:
            return False
        record.status           = AlertStatus.ESCALATED
        record.escalation_count += 1
        ts = datetime.now(timezone.utc).isoformat()
        record.audit_trail.append(f"{ts} — Escalated (count={record.escalation_count}): {reason}")
        logger.warning("[Agent-10] Alert %s escalated (count=%d): %s",
                       notification_id, record.escalation_count, reason)
        self._dispatch(record, escalation=True)
        return True

    def resolve(self, notification_id: str, resolved_by: str, outcome: str = "") -> bool:
        """Close an alert and record outcome."""
        record = self._alert_store.get(notification_id)
        if not record:
            return False
        record.status = AlertStatus.RESOLVED
        ts = datetime.now(timezone.utc).isoformat()
        record.audit_trail.append(f"{ts} — Resolved by {resolved_by}. Outcome: {outcome or 'N/A'}")
        logger.info("[Agent-10] Alert %s resolved by %s", notification_id, resolved_by)
        return True

    def get_active_alerts(self, severity: SeverityLevel | None = None) -> list[AlertRecord]:
        """Return all non-resolved alerts, optionally filtered by severity."""
        return [
            r for r in self._alert_store.values()
            if r.status != AlertStatus.RESOLVED
            and (severity is None or r.severity_level == severity)
        ]

    def get_audit_trail(self, notification_id: str) -> list[str]:
        record = self._alert_store.get(notification_id)
        return record.audit_trail if record else []

    # ── Stage 2: Prompt Construction ─────────────────────────────────────────

    @staticmethod
    def _build_prompt(event: EmergencyEvent, severity: SeverityLevel) -> str:
        triage_context = {
            SeverityLevel.CRITICAL: "CODE RED — life-threatening emergency requiring immediate response within 2 minutes.",
            SeverityLevel.HIGH:     "HIGH PRIORITY — urgent condition requiring response within 10 minutes.",
            SeverityLevel.MODERATE: "MODERATE — requires physician assessment within 30 minutes.",
            SeverityLevel.LOW:      "LOW PRIORITY — non-urgent, routine escalation.",
        }[severity]

        system_prompt = (
            "You are Agent-10, a clinical emergency dispatch AI embedded in a hospital command system. "
            "Produce a structured alert with EXACTLY the following labelled sections — no extra commentary:\n\n"
            "TRIAGE_CODE: [1–2 word code, e.g. CARDIAC ALERT, RESP DISTRESS]\n"
            "PHYSICIAN: [1–2 sentence technical message for the attending physician — clinical terminology, direct]\n"
            "PATIENT: [1–2 sentence calm, empathetic message for the patient — plain language, reassuring]\n"
            "ACTIONS:\n"
            "1. [Immediate action]\n"
            "2. [Second priority action]\n"
            "3. [Third priority action]\n"
            "ESCALATION_NOTE: [One sentence on when to escalate further, or 'None' if not applicable]"
        )

        user_prompt = (
            f"Triage context: {triage_context}\n"
            f"Patient ID: {event.patient_id}\n"
            f"Event details: {event.event_details}\n"
            f"Reported severity: {event.severity}"
        )

        return (
            f"<|system|>\n{system_prompt}\n</s>\n"
            f"<|user|>\n{user_prompt}\n</s>\n"
            f"<|assistant|>\n"
        )

    # ── Stage 3: LLM Invocation ───────────────────────────────────────────────

    def _call_llm(self, prompt: str) -> str:
        self._ensure_llm_loaded()
        try:
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens     = LLM_MAX_TOKENS,
                do_sample          = True,
                temperature        = LLM_TEMPERATURE,
                top_p              = LLM_TOP_P,
                repetition_penalty = LLM_REP_PENALTY,
                pad_token_id       = self.llm.pipe.tokenizer.eos_token_id,
            )
            raw = outputs[0]["generated_text"]
            return raw.split("<|assistant|>")[-1].strip()
        except Exception as exc:  # noqa: BLE001
            logger.error("[Agent-10] LLM call failed: %s", exc, exc_info=True)
            return ""

    def _ensure_llm_loaded(self) -> None:
        if not self._llm_loaded:
            self.llm.load()
            self._llm_loaded = True

    # ── Stage 4: Multi-Strategy LLM Output Parser ─────────────────────────────

    @staticmethod
    def _parse_llm_output(text: str, severity: SeverityLevel) -> ParsedAlertContent:
        """
        Extract structured fields from LLM output using three complementary
        strategies in order of precision:
            1. Labelled-line exact match
            2. Regex section extraction
            3. Fallback defaults
        """
        physician_msg  = ""
        patient_msg    = ""
        triage_code    = ""
        escalation_note = ""
        actions: list[str] = []

        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

        # ── Strategy 1: Labelled-line extraction ──────────────────────────────
        i = 0
        while i < len(lines):
            upper = lines[i].upper()

            if upper.startswith("TRIAGE_CODE"):
                triage_code = _extract_value(lines[i]) or (lines[i + 1] if i + 1 < len(lines) else "")
            elif upper.startswith("PHYSICIAN"):
                physician_msg = _extract_value(lines[i]) or (lines[i + 1] if i + 1 < len(lines) else "")
            elif upper.startswith("PATIENT"):
                patient_msg = _extract_value(lines[i]) or (lines[i + 1] if i + 1 < len(lines) else "")
            elif upper.startswith("ESCALATION_NOTE"):
                escalation_note = _extract_value(lines[i]) or (lines[i + 1] if i + 1 < len(lines) else "")
            elif upper.startswith("ACTIONS"):
                # Collect numbered lines that follow
                j = i + 1
                while j < len(lines) and len(actions) < 5:
                    if re.match(r"^\d[\.\)]\s+", lines[j]):
                        actions.append(re.sub(r"^\d[\.\)]\s+", "", lines[j]))
                    elif lines[j][0].isdigit():
                        actions.append(lines[j][1:].lstrip(". )").strip())
                    else:
                        break
                    j += 1
            i += 1

        # ── Strategy 2: Regex fallback for missed sections ────────────────────
        if not physician_msg:
            m = re.search(r"PHYSICIAN[:\s]+(.+?)(?=PATIENT|ACTIONS|TRIAGE|ESCALATION|$)",
                          text, re.IGNORECASE | re.DOTALL)
            physician_msg = m.group(1).strip().splitlines()[0].strip() if m else ""

        if not patient_msg:
            m = re.search(r"PATIENT[:\s]+(.+?)(?=PHYSICIAN|ACTIONS|TRIAGE|ESCALATION|$)",
                          text, re.IGNORECASE | re.DOTALL)
            patient_msg = m.group(1).strip().splitlines()[0].strip() if m else ""

        if not actions:
            numbered = re.findall(r"\d[\.\)]\s+(.+)", text)
            actions = [a.strip() for a in numbered[:5]]

        # ── Strategy 3: Severity-aware fallback defaults ──────────────────────
        defaults = _severity_defaults(severity)

        return ParsedAlertContent(
            physician_message = physician_msg  or defaults["physician"],
            patient_message   = patient_msg   or defaults["patient"],
            priority_actions  = actions[:3]   if len(actions) >= 3 else defaults["actions"],
            triage_code       = triage_code   or defaults["triage_code"],
            escalation_note   = escalation_note or defaults["escalation_note"],
        )

    # ── Stage 2–4 Combined ───────────────────────────────────────────────────

    def _generate_alert_content(
        self, event: EmergencyEvent, severity: SeverityLevel
    ) -> ParsedAlertContent:
        prompt   = self._build_prompt(event, severity)
        raw_text = self._call_llm(prompt)
        if not raw_text:
            logger.warning("[Agent-10] LLM returned empty response — using fallback defaults")
            return ParsedAlertContent(**_severity_defaults(severity))

        content = self._parse_llm_output(raw_text, severity)
        logger.debug("[Agent-10] Parsed alert content: %s", content)
        return content

    # ── Stage 7: Multi-Channel Dispatch Simulation ───────────────────────────

    def _dispatch(self, record: AlertRecord, escalation: bool = False) -> None:
        channels = record.routing_channels
        label    = "ESCALATION" if escalation else "DISPATCH"
        ts       = datetime.now(timezone.utc).isoformat()

        for channel in channels:
            route_msg = (
                f"[{label}] [{record.severity_level.value.upper()}] "
                f"[{channel.value.upper()}] → {record.notification.physician_message}"
            )
            logger.info("[Agent-10] %s", route_msg)
            record.audit_trail.append(f"{ts} — {route_msg}")

        # Log SLA target
        logger.info(
            "[Agent-10] SLA target: %d min | Team: %s | Patient: %s",
            record.sla_minutes,
            ", ".join(record.response_team),
            record.notification.patient_id,
        )


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

def _extract_value(line: str) -> str:
    """Extract the value portion after a colon label, stripping whitespace."""
    if ":" in line:
        return line.split(":", 1)[1].strip()
    return ""


def _severity_defaults(severity: SeverityLevel) -> dict[str, Any]:
    """Return safe, clinically appropriate defaults for each severity tier."""
    defaults: dict[SeverityLevel, dict[str, Any]] = {
        SeverityLevel.CRITICAL: {
            "physician":       "CRITICAL ALERT: Patient requires immediate physician assessment and rapid response activation.",
            "patient":         "You are being closely monitored and our emergency team is responding right now. Please stay as calm as possible.",
            "actions":         ["Activate rapid response team immediately", "Secure airway and IV access", "Initiate continuous cardiac monitoring"],
            "triage_code":     "CODE RED",
            "escalation_note": "Escalate to ICU attending if no response within 2 minutes.",
        },
        SeverityLevel.HIGH: {
            "physician":       "HIGH PRIORITY: Urgent physician review required within 10 minutes.",
            "patient":         "Your care team has been notified and will be with you very shortly. Please press your call button if symptoms worsen.",
            "actions":         ["Notify attending physician immediately", "Obtain urgent 12-lead ECG and bloods", "Prepare emergency medications"],
            "triage_code":     "URGENT",
            "escalation_note": "Escalate to rapid response if no physician response within 10 minutes.",
        },
        SeverityLevel.MODERATE: {
            "physician":       "MODERATE PRIORITY: Patient requires physician assessment within 30 minutes.",
            "patient":         "Your nurse is aware of your situation and the doctor has been informed. Someone will be with you soon.",
            "actions":         ["Notify charge nurse and attending physician", "Obtain relevant observations and bloods", "Review current medications and interventions"],
            "triage_code":     "REVIEW",
            "escalation_note": "Escalate if clinical condition deteriorates or no response within 30 minutes.",
        },
        SeverityLevel.LOW: {
            "physician":       "ROUTINE ALERT: Non-urgent clinical update requiring physician awareness.",
            "patient":         "Your care team has been updated about your condition. A nurse will check in with you shortly.",
            "actions":         ["Inform bedside nurse", "Document in patient record", "Schedule routine review within 2 hours"],
            "triage_code":     "ROUTINE",
            "escalation_note": "None",
        },
    }
    return defaults[severity]