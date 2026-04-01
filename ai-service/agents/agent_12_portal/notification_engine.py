"""
Agent-08: Patient Communication Hub — Notification Intelligence Engine

Responsibilities:
  - Event-driven, personalised multi-channel patient notifications
  - Channel-aware message rendering (SMS brevity, email richness, push, in-app)
  - Urgency-tiered tone and delivery prioritisation
  - LLM-powered personalised copy with structured extraction
  - Rule-based fallback template library (zero LLM dependency path)
  - Delivery tracking, retry logic, and history management
  - Preference & opt-out enforcement (GDPR / HIPAA compliant)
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

from .models import DeliveryReport, NotificationMessage, PatientNotificationRequest

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Enums & Constants
# ─────────────────────────────────────────────────────────────────────────────

class Channel(str, Enum):
    EMAIL   = "email"
    SMS     = "sms"
    PUSH    = "push"
    IN_APP  = "in_app"
    PORTAL  = "portal"


class UrgencyLevel(str, Enum):
    CRITICAL  = "Critical"     # Immediate life/health risk
    HIGH      = "High"         # Urgent but not immediately life-threatening
    ROUTINE   = "Routine"      # Standard scheduled communication
    LOW       = "Low"          # Informational / general wellness


class DeliveryStatus(str, Enum):
    QUEUED    = "queued"
    SENT      = "sent"
    DELIVERED = "delivered"
    FAILED    = "failed"
    SKIPPED   = "skipped"      # e.g., user opted out of channel


# Channel character/word limits
CHANNEL_LIMITS: dict[Channel, int | None] = {
    Channel.SMS:    160,    # hard SMS limit
    Channel.PUSH:   100,    # push notification body limit
    Channel.EMAIL:  None,   # no limit
    Channel.IN_APP: 300,
    Channel.PORTAL: None,
}

# Urgency → LLM temperature (critical = more deterministic)
URGENCY_TEMPERATURE: dict[UrgencyLevel, float] = {
    UrgencyLevel.CRITICAL: 0.15,
    UrgencyLevel.HIGH:     0.30,
    UrgencyLevel.ROUTINE:  0.65,
    UrgencyLevel.LOW:      0.70,
}

# Urgency → delivery priority (1 = highest)
URGENCY_PRIORITY: dict[UrgencyLevel, int] = {
    UrgencyLevel.CRITICAL: 1,
    UrgencyLevel.HIGH:     2,
    UrgencyLevel.ROUTINE:  3,
    UrgencyLevel.LOW:      4,
}

LLM_MAX_TOKENS  = 350
MAX_RETRIES     = 3


# ─────────────────────────────────────────────────────────────────────────────
# Fallback Template Library
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class MessageTemplate:
    subject:        str
    body:           str
    cta:            str
    sms_body:       str   # Short SMS-safe version


FALLBACK_TEMPLATES: dict[str, MessageTemplate] = {
    "APPOINTMENT_REMINDER": MessageTemplate(
        subject  = "Upcoming Appointment Reminder",
        body     = (
            "Dear {patient_name},\n\n"
            "This is a friendly reminder about your upcoming appointment.\n\n"
            "{event_details}\n\n"
            "Please arrive 10 minutes early and bring any relevant documents.\n\n"
            "If you need to reschedule, please contact us at least 24 hours in advance.\n\n"
            "Warm regards,\nClinicAI Care Team"
        ),
        cta      = "Confirm Appointment",
        sms_body = "Reminder: You have an upcoming appointment. {event_details}. Reply CONFIRM or call us to reschedule.",
    ),
    "LAB_RESULTS_READY": MessageTemplate(
        subject  = "Your Lab Results Are Ready",
        body     = (
            "Dear {patient_name},\n\n"
            "Your recent lab results are now available in your patient portal.\n\n"
            "{event_details}\n\n"
            "Your care team will review these results and may contact you "
            "if further action is required. You can also book a follow-up consultation.\n\n"
            "Warm regards,\nClinicAI Care Team"
        ),
        cta      = "View Results in Portal",
        sms_body = "Your lab results are ready. Log in to your ClinicAI portal to view them.",
    ),
    "MEDICATION_REMINDER": MessageTemplate(
        subject  = "Medication Reminder",
        body     = (
            "Dear {patient_name},\n\n"
            "This is your scheduled medication reminder.\n\n"
            "{event_details}\n\n"
            "Please take your medication as prescribed. If you experience any side effects, "
            "contact your healthcare provider.\n\n"
            "Warm regards,\nClinicAI Care Team"
        ),
        cta      = "Log Dose Taken",
        sms_body = "Medication reminder: {event_details}. Log this dose in your ClinicAI app.",
    ),
    "CRITICAL_ALERT": MessageTemplate(
        subject  = "URGENT: Action Required",
        body     = (
            "Dear {patient_name},\n\n"
            "IMPORTANT: Your care team requires your immediate attention.\n\n"
            "{event_details}\n\n"
            "Please contact your healthcare provider or emergency services immediately "
            "if you are experiencing a medical emergency.\n\n"
            "ClinicAI Care Team"
        ),
        cta      = "Contact Care Team Now",
        sms_body = "URGENT: {event_details}. Contact your care team immediately or call emergency services.",
    ),
    "DEFAULT": MessageTemplate(
        subject  = "Update from ClinicAI",
        body     = (
            "Dear {patient_name},\n\n"
            "{event_details}\n\n"
            "Log in to your patient portal for full details.\n\n"
            "Warm regards,\nClinicAI Care Team"
        ),
        cta      = "Open Patient Portal",
        sms_body = "ClinicAI update: {event_details}. See your portal for details.",
    ),
}


# ─────────────────────────────────────────────────────────────────────────────
# Internal Data Structures
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class ParsedContent:
    subject:  str
    body:     str
    cta:      str


@dataclass
class ChannelPayload:
    """Final rendered payload ready for a specific channel."""
    channel:   Channel
    subject:   str
    body:      str
    cta:       str
    truncated: bool = False    # True if body was truncated to fit channel limit


@dataclass
class DeliveryAttempt:
    notification_id: str
    channel:         Channel
    patient_id:      str
    status:          DeliveryStatus
    timestamp:       datetime
    error:           str | None = None
    retry_count:     int        = 0


# ─────────────────────────────────────────────────────────────────────────────
# Agent-08: Patient Communication Hub
# ─────────────────────────────────────────────────────────────────────────────

class NotificationEngine:
    """
    Agent-08 Patient Communication Hub.

    Pipeline per notification request:
        1. Validate request and resolve urgency tier
        2. Check opt-out preferences per channel
        3. Generate personalised copy via LLM (with template fallback)
        4. Render channel-specific payloads (truncation, formatting)
        5. Fan-out to all opted-in channels with delivery simulation
        6. Record delivery attempts and update history
        7. Return NotificationMessage list + DeliveryReport
    """

    def __init__(self) -> None:
        self.llm          = OllamaEngine()
        self._llm_loaded  = False

        # Append-only notification history
        self._history:  list[NotificationMessage]  = []
        # Delivery attempt log
        self._delivery: list[DeliveryAttempt]      = []
        # Opt-out registry: patient_id → set of opted-out channels
        self._optouts:  dict[str, set[Channel]]    = {}

    # ── Public: Process a notification request ────────────────────────────────

    def process_notification(
        self, req: PatientNotificationRequest
    ) -> tuple[list[NotificationMessage], DeliveryReport]:
        """
        Main entry point. Process a notification request and fan out to
        all eligible channels. Returns (messages, delivery_report).
        """
        urgency    = self._resolve_urgency(req.urgency)
        event_key  = self._normalise_event_key(req.event_type)
        patient_name = getattr(req, "patient_name", "Patient")

        logger.info(
            "[Agent-08] Processing notification for patient=%s event=%s urgency=%s channels=%s",
            req.patient_id, event_key, urgency.value, req.channel_preference,
        )

        # Stage 2: Filter opted-out channels
        eligible_channels = self._filter_opted_out(req.patient_id, req.channel_preference)
        if not eligible_channels:
            logger.warning(
                "[Agent-08] All channels opted out for patient %s — no messages sent.",
                req.patient_id,
            )
            return [], DeliveryReport(
                patient_id     = req.patient_id,
                event_type     = req.event_type,
                total_sent     = 0,
                total_failed   = 0,
                channels_sent  = [],
                channels_failed= list(req.channel_preference),
                timestamp      = datetime.now(timezone.utc).isoformat(),
            )

        # Stage 3: Generate copy
        parsed = self._generate_content(req, urgency, event_key, patient_name)

        # Stage 4–6: Render + fan-out
        messages: list[NotificationMessage] = []
        sent_channels:   list[str] = []
        failed_channels: list[str] = []

        for raw_channel in eligible_channels:
            channel = self._resolve_channel(raw_channel)
            payload = self._render_for_channel(parsed, channel)
            msg     = self._build_message(req, channel, payload)

            attempt = self._dispatch(msg, req.patient_id)
            self._delivery.append(attempt)
            self._history.append(msg)
            messages.append(msg)

            if attempt.status in (DeliveryStatus.SENT, DeliveryStatus.DELIVERED):
                sent_channels.append(channel.value)
            else:
                failed_channels.append(channel.value)

        report = DeliveryReport(
            patient_id      = req.patient_id,
            event_type      = req.event_type,
            total_sent      = len(sent_channels),
            total_failed    = len(failed_channels),
            channels_sent   = sent_channels,
            channels_failed = failed_channels,
            priority        = URGENCY_PRIORITY[urgency],
            timestamp       = datetime.now(timezone.utc).isoformat(),
        )

        logger.info(
            "[Agent-08] Delivery complete: sent=%d failed=%d patient=%s",
            len(sent_channels), len(failed_channels), req.patient_id,
        )

        return messages, report

    # ── Stage 2: Opt-out filtering ────────────────────────────────────────────

    def _filter_opted_out(self, patient_id: str, channels: list[str]) -> list[str]:
        optout = self._optouts.get(patient_id, set())
        filtered = []
        for c in channels:
            if Channel(c.lower()) in optout:
                logger.info("[Agent-08] Patient %s opted out of channel %s — skipping.", patient_id, c)
            else:
                filtered.append(c)
        return filtered

    # ── Stage 3: Content generation ───────────────────────────────────────────

    def _generate_content(
        self,
        req:          PatientNotificationRequest,
        urgency:      UrgencyLevel,
        event_key:    str,
        patient_name: str,
    ) -> ParsedContent:
        prompt  = self._build_prompt(req, urgency, patient_name)
        raw     = self._call_llm(prompt, urgency)

        if raw:
            parsed = self._parse_llm_output(raw, event_key)
            # Validate — fall back if subject or body is suspiciously empty
            if len(parsed.subject.strip()) > 5 and len(parsed.body.strip()) > 20:
                return parsed
            logger.warning("[Agent-08] LLM output too sparse — falling back to template.")

        return self._template_fallback(event_key, req.event_details, patient_name)

    def _build_prompt(
        self,
        req:          PatientNotificationRequest,
        urgency:      UrgencyLevel,
        patient_name: str,
    ) -> str:
        tone_guide = {
            UrgencyLevel.CRITICAL: "urgent and clear — patient safety is paramount. Be direct. No filler.",
            UrgencyLevel.HIGH:     "serious but reassuring — patient needs to act but should not panic.",
            UrgencyLevel.ROUTINE:  "warm, friendly, and helpful — routine clinical communication.",
            UrgencyLevel.LOW:      "conversational and supportive — general wellness update.",
        }[urgency]

        system_prompt = (
            "You are Agent-08, a patient communication AI for ClinicAI. "
            "Generate a personalised, empathetic patient notification. "
            f"Tone: {tone_guide}\n\n"
            "Output EXACTLY the following labelled sections — no extra commentary:\n"
            "SUBJECT: [concise, clear subject line]\n"
            "BODY: [personalised message body, 3–5 sentences, warm and plain language]\n"
            "CTA: [single clear call-to-action phrase, e.g. 'View Results in Portal']\n"
            "SMS: [1–2 sentence SMS-safe version, under 150 characters]"
        )

        user_prompt = (
            f"Patient name: {patient_name}\n"
            f"Event type: {req.event_type}\n"
            f"Event details: {req.event_details}\n"
            f"Urgency: {urgency.value}"
        )

        return (
            f"<|system|>\n{system_prompt}\n</s>\n"
            f"<|user|>\n{user_prompt}\n</s>\n"
            f"<|assistant|>\n"
        )

    def _call_llm(self, prompt: str, urgency: UrgencyLevel) -> str:
        self._ensure_llm_loaded()
        temperature = URGENCY_TEMPERATURE[urgency]
        try:
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens     = LLM_MAX_TOKENS,
                do_sample          = temperature > 0.2,
                temperature        = temperature,
                top_p              = 0.9,
                repetition_penalty = 1.1,
                pad_token_id       = self.llm.pipe.tokenizer.eos_token_id,
            )
            return outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()
        except Exception as exc:  # noqa: BLE001
            logger.error("[Agent-08] LLM call failed: %s", exc, exc_info=True)
            return ""

    # ── Multi-strategy LLM output parser ─────────────────────────────────────

    @staticmethod
    def _parse_llm_output(text: str, event_key: str) -> ParsedContent:
        subject = ""
        body    = ""
        cta     = ""
        sms     = ""

        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

        # Strategy 1: labelled lines
        body_lines: list[str] = []
        in_body = False

        for i, line in enumerate(lines):
            up = line.upper()
            if up.startswith("SUBJECT:") or up.startswith("SUBJECT "):
                subject  = _extract_value(line)
                in_body  = False
            elif up.startswith("BODY:") or up.startswith("BODY "):
                body_val = _extract_value(line)
                if body_val:
                    body_lines.append(body_val)
                in_body = True
            elif up.startswith("CTA:") or up.startswith("CALL TO ACTION"):
                cta     = _extract_value(line)
                in_body = False
            elif up.startswith("SMS:"):
                sms     = _extract_value(line)
                in_body = False
            elif in_body:
                body_lines.append(line)

        if body_lines:
            body = "\n".join(body_lines).strip()

        # Strategy 2: regex fallback for missed sections
        if not subject:
            m = re.search(r"SUBJECT[:\s]+(.+?)(?=BODY|CTA|SMS|$)", text, re.IGNORECASE | re.DOTALL)
            subject = m.group(1).strip().splitlines()[0].strip() if m else ""

        if not body:
            m = re.search(r"BODY[:\s]+(.+?)(?=CTA|SMS|SUBJECT|$)", text, re.IGNORECASE | re.DOTALL)
            body = m.group(1).strip() if m else text.strip()

        if not cta:
            m = re.search(r"CTA[:\s]+(.+?)(?=SMS|$)", text, re.IGNORECASE)
            cta = m.group(1).strip() if m else "Open Patient Portal"

        return ParsedContent(
            subject = subject or f"ClinicAI: {event_key.replace('_', ' ').title()}",
            body    = body,
            cta     = cta,
        )

    # ── Template fallback ─────────────────────────────────────────────────────

    @staticmethod
    def _template_fallback(
        event_key:    str,
        event_details: str,
        patient_name: str,
    ) -> ParsedContent:
        tmpl = FALLBACK_TEMPLATES.get(event_key, FALLBACK_TEMPLATES["DEFAULT"])
        body = tmpl.body.format(
            patient_name  = patient_name,
            event_details = event_details,
        )
        return ParsedContent(subject=tmpl.subject, body=body, cta=tmpl.cta)

    # ── Stage 4: Channel-specific rendering ───────────────────────────────────

    @staticmethod
    def _render_for_channel(parsed: ParsedContent, channel: Channel) -> ChannelPayload:
        limit = CHANNEL_LIMITS.get(channel)
        body  = parsed.body

        # SMS: use compact version (strip paragraphs, hard truncate)
        if channel == Channel.SMS:
            # Flatten to single line
            body      = " ".join(parsed.body.splitlines()).strip()
            body      = re.sub(r"\s+", " ", body)
            truncated = False
            if limit and len(body) > limit:
                body      = body[:limit - 3].rstrip() + "…"
                truncated = True
            return ChannelPayload(
                channel   = channel,
                subject   = "",            # SMS has no subject field
                body      = body,
                cta       = parsed.cta,
                truncated = truncated,
            )

        # PUSH: subject as title, short body
        if channel == Channel.PUSH:
            truncated = False
            if limit and len(body) > limit:
                body      = body[:limit - 3].rstrip() + "…"
                truncated = True
            return ChannelPayload(
                channel   = channel,
                subject   = parsed.subject,
                body      = body,
                cta       = parsed.cta,
                truncated = truncated,
            )

        # EMAIL / IN_APP / PORTAL: full body, no truncation
        return ChannelPayload(
            channel   = channel,
            subject   = parsed.subject,
            body      = body,
            cta       = parsed.cta,
            truncated = False,
        )

    # ── Stage 5: Build NotificationMessage ───────────────────────────────────

    @staticmethod
    def _build_message(
        req:     PatientNotificationRequest,
        channel: Channel,
        payload: ChannelPayload,
    ) -> NotificationMessage:
        return NotificationMessage(
            notification_id = str(uuid.uuid4()),
            patient_id      = req.patient_id,
            channel         = channel.value,
            subject         = payload.subject,
            body            = payload.body,
            call_to_action  = payload.cta,
            event_type      = req.event_type,
            urgency         = req.urgency,
            truncated       = payload.truncated,
            created_at      = datetime.now(timezone.utc).isoformat(),
        )

    # ── Stage 6: Dispatch simulation ─────────────────────────────────────────

    def _dispatch(
        self, msg: NotificationMessage, patient_id: str, retry: int = 0
    ) -> DeliveryAttempt:
        attempt = DeliveryAttempt(
            notification_id = msg.notification_id,
            channel         = Channel(msg.channel),
            patient_id      = patient_id,
            status          = DeliveryStatus.SENT,
            timestamp       = datetime.now(timezone.utc),
            retry_count     = retry,
        )

        try:
            # Simulate dispatch — replace with real gateway (Twilio, SES, FCM, etc.)
            logger.info(
                "[Agent-08] [%s] → patient=%s | %s | body_len=%d",
                msg.channel.upper(), patient_id,
                msg.subject or "(no subject)",
                len(msg.body),
            )
            attempt.status = DeliveryStatus.SENT

        except Exception as exc:  # noqa: BLE001
            logger.error("[Agent-08] Dispatch failed on %s: %s", msg.channel, exc)
            if retry < MAX_RETRIES:
                logger.info("[Agent-08] Retrying (%d/%d)…", retry + 1, MAX_RETRIES)
                return self._dispatch(msg, patient_id, retry + 1)
            attempt.status = DeliveryStatus.FAILED
            attempt.error  = str(exc)

        return attempt

    # ── Public: Opt-out Management ────────────────────────────────────────────

    def opt_out(self, patient_id: str, channel: str) -> None:
        """Register a patient opt-out for a specific channel (GDPR right to opt-out)."""
        ch = Channel(channel.lower())
        self._optouts.setdefault(patient_id, set()).add(ch)
        logger.info("[Agent-08] Patient %s opted out of channel %s.", patient_id, ch.value)

    def opt_in(self, patient_id: str, channel: str) -> None:
        """Re-register a patient for a previously opted-out channel."""
        ch = Channel(channel.lower())
        self._optouts.get(patient_id, set()).discard(ch)
        logger.info("[Agent-08] Patient %s opted back in to channel %s.", patient_id, ch.value)

    def get_opt_outs(self, patient_id: str) -> list[str]:
        return [ch.value for ch in self._optouts.get(patient_id, set())]

    # ── Public: History & Reporting ───────────────────────────────────────────

    def get_history(
        self,
        patient_id: str | None  = None,
        channel:    str | None  = None,
        event_type: str | None  = None,
        limit:      int         = 50,
    ) -> list[NotificationMessage]:
        results = self._history
        if patient_id:
            results = [m for m in results if m.patient_id == patient_id]
        if channel:
            results = [m for m in results if m.channel == channel]
        if event_type:
            results = [m for m in results if m.event_type == event_type]
        return results[-limit:]

    def get_delivery_stats(self) -> dict[str, Any]:
        total    = len(self._delivery)
        sent     = sum(1 for d in self._delivery if d.status == DeliveryStatus.SENT)
        failed   = sum(1 for d in self._delivery if d.status == DeliveryStatus.FAILED)
        retried  = sum(1 for d in self._delivery if d.retry_count > 0)

        by_channel: dict[str, dict[str, int]] = {}
        for attempt in self._delivery:
            ch = attempt.channel.value
            by_channel.setdefault(ch, {"sent": 0, "failed": 0})
            if attempt.status == DeliveryStatus.SENT:
                by_channel[ch]["sent"] += 1
            else:
                by_channel[ch]["failed"] += 1

        return {
            "total_attempts":  total,
            "sent":            sent,
            "failed":          failed,
            "retried":         retried,
            "success_rate":    round(sent / total * 100, 1) if total else 0.0,
            "by_channel":      by_channel,
        }

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _ensure_llm_loaded(self) -> None:
        if not self._llm_loaded:
            self.llm.load()
            self._llm_loaded = True

    @staticmethod
    def _resolve_urgency(urgency_str: str) -> UrgencyLevel:
        mapping = {
            "critical":  UrgencyLevel.CRITICAL,
            "high":      UrgencyLevel.HIGH,
            "urgent":    UrgencyLevel.HIGH,
            "routine":   UrgencyLevel.ROUTINE,
            "normal":    UrgencyLevel.ROUTINE,
            "low":       UrgencyLevel.LOW,
            "info":      UrgencyLevel.LOW,
        }
        return mapping.get(urgency_str.lower(), UrgencyLevel.ROUTINE)

    @staticmethod
    def _normalise_event_key(event_type: str) -> str:
        """Normalise event_type string to uppercase underscore key for template lookup."""
        return re.sub(r"[\s\-]+", "_", event_type.strip()).upper()

    @staticmethod
    def _resolve_channel(raw: str) -> Channel:
        try:
            return Channel(raw.lower())
        except ValueError:
            logger.warning("[Agent-08] Unknown channel '%s' — defaulting to IN_APP.", raw)
            return Channel.IN_APP


# ─────────────────────────────────────────────────────────────────────────────
# Helper
# ─────────────────────────────────────────────────────────────────────────────

def _extract_value(line: str) -> str:
    """Extract the value portion after a colon label."""
    if ":" in line:
        return line.split(":", 1)[1].strip()
    return ""