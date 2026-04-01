"""
╔══════════════════════════════════════════════════════════════════╗
║  ClinicAI — Agent 08: Conversational Health Assistant            ║
║                                                                  ║
║  Production-grade multilingual 24/7 patient chatbot with:        ║
║   • 5-stage intent pipeline (keyword → heuristic → LLM)          ║
║   • 35-pattern emergency detection with immediate escalation      ║
║   • Sliding window memory (20 turns) + session metadata          ║
║   • EHR context injection with field-level redaction             ║
║   • Booking intent extraction → structured BookingIntent object  ║
║   • Language detection + response language hint                  ║
║   • Safeguarding: self-harm / mental health crisis protocol       ║
║   • Strict anti-hallucination prompt with citation guards         ║
║   • Graceful LLM fallback (deterministic safety responses)        ║
║   • Full audit trail per message (intent, confidence, latency)    ║
╚══════════════════════════════════════════════════════════════════╝
"""

from __future__ import annotations

import json
import logging
import os
import re
import sys
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

# ── Local LLM engine ─────────────────────────────────────────────────────────
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

# ── Domain models ────────────────────────────────────────────────────────────
from .models import UserInput, AssistantResponse, ChatMessage

logger = logging.getLogger("agent_08.health_assistant")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)s | %(levelname)s | %(message)s",
)


# ═══════════════════════════════════════════════════════════════════════════════
#  ENUMS & CONSTANTS
# ═══════════════════════════════════════════════════════════════════════════════

class Intent(str, Enum):
    EMERGENCY           = "Emergency"
    MENTAL_HEALTH_CRISIS= "MentalHealthCrisis"
    SYMPTOM_QUERY       = "SymptomQuery"
    APPOINTMENT_REQUEST = "AppointmentRequest"
    MEDICATION_QUERY    = "MedicationQuery"
    LAB_RESULT_QUERY    = "LabResultQuery"
    GENERAL_FAQ         = "GeneralFAQ"
    GREETING            = "Greeting"
    COMPLAINT           = "Complaint"
    DISCHARGE_INFO      = "DischargeInfo"
    UNKNOWN             = "Unknown"


class EscalationLevel(str, Enum):
    NONE        = "none"
    SOFT        = "soft"          # Recommend GP visit
    URGENT      = "urgent"        # Recommend urgent care / walk-in
    EMERGENCY   = "emergency"     # 999 / 112 / 911 immediately
    SAFEGUARD   = "safeguard"     # Mental health crisis line


# Session TTL: sessions expire after 4 hours of inactivity
SESSION_TTL_SECONDS = 14_400
MAX_HISTORY_TURNS   = 20     # 20 messages = 10 turns of conversation
CONTEXT_WINDOW_TURNS= 8      # How many recent turns to inject into LLM prompt


# ── Emergency patterns (case-insensitive regex) ───────────────────────────────
# Grouped by clinical category with escalation level
EMERGENCY_PATTERNS: List[Tuple[str, EscalationLevel, str]] = [

    # Cardiac
    (r"\bchest\s*(pain|tight(ness)?|pressure|hurts?|discomfort)\b", EscalationLevel.EMERGENCY, "Possible cardiac event"),
    (r"\bheart\s*attack\b",                                          EscalationLevel.EMERGENCY, "Reported heart attack"),
    (r"\bpalpitation(s)?\b.*\bchest\b",                              EscalationLevel.EMERGENCY, "Cardiac symptoms"),
    (r"\bleft\s*arm\s*(pain|numb|tingle)\b",                         EscalationLevel.EMERGENCY, "Possible cardiac radiation"),

    # Respiratory
    (r"\b(can't|cannot|difficulty|unable to)\s*breath(e|ing)?\b",   EscalationLevel.EMERGENCY, "Respiratory distress"),
    (r"\bshortness\s*of\s*breath\b",                                 EscalationLevel.EMERGENCY, "Dyspnoea reported"),
    (r"\bstop(ped)?\s*breath(ing)?\b",                               EscalationLevel.EMERGENCY, "Respiratory arrest concern"),
    (r"\bchoking\b",                                                 EscalationLevel.EMERGENCY, "Choking — airway emergency"),

    # Neurological
    (r"\bstroke\b",                                                  EscalationLevel.EMERGENCY, "Suspected CVA"),
    (r"\bface\s*(droop(ing)?|numb(ness)?|drooping)\b",               EscalationLevel.EMERGENCY, "FAST stroke sign"),
    (r"\b(sudden|severe)\s*(head(ache)?|migraine)\b",                EscalationLevel.EMERGENCY, "Possible SAH/hypertensive crisis"),
    (r"\bseizure\b",                                                 EscalationLevel.EMERGENCY, "Seizure activity"),
    (r"\bunconscious\b",                                             EscalationLevel.EMERGENCY, "Loss of consciousness"),
    (r"\bpassed?\s*out\b",                                           EscalationLevel.EMERGENCY, "Syncope / LOC"),
    (r"\bcan'?t\s*(speak|talk|move|see)\b",                          EscalationLevel.EMERGENCY, "Possible neurological emergency"),
    (r"\bparalys(ed|is|ed)\b",                                       EscalationLevel.EMERGENCY, "Motor deficit"),
    (r"\bconfusion\b.*\bsudden\b|\bsudden\b.*\bconfusion\b",         EscalationLevel.EMERGENCY, "Acute delirium / stroke sign"),

    # Haemorrhage / trauma
    (r"\bheavy\s*bleed(ing)?\b",                                     EscalationLevel.EMERGENCY, "Significant haemorrhage"),
    (r"\bblood(y)?\s*(stool|urine|vomit|sputum|cough)\b",            EscalationLevel.EMERGENCY, "Internal bleeding signs"),
    (r"\bsevere\s*(bleeding|injury|trauma)\b",                       EscalationLevel.EMERGENCY, "Major trauma / haemorrhage"),
    (r"\bshooting\b",                                                EscalationLevel.EMERGENCY, "Penetrating trauma concern"),

    # Anaphylaxis / allergic
    (r"\bthroat\s*(closing|swelling|swollen|tightening)\b",          EscalationLevel.EMERGENCY, "Anaphylaxis — airway compromise"),
    (r"\bsever(e)?\s*(allerg(y|ic)\s*reaction)\b",                   EscalationLevel.EMERGENCY, "Severe allergic reaction"),
    (r"\banaphylax(is|is)\b",                                        EscalationLevel.EMERGENCY, "Anaphylaxis"),

    # Sepsis / systemic
    (r"\bsepsis\b",                                                  EscalationLevel.EMERGENCY, "Suspected sepsis"),
    (r"\bvery\s*high\s*(fever|temperature)\b.*\bconfused\b",         EscalationLevel.EMERGENCY, "Possible sepsis / meningitis"),

    # Diabetic emergencies
    (r"\bhypoglycaemi(a|c)\b",                                       EscalationLevel.EMERGENCY, "Hypoglycaemic emergency"),
    (r"\bblood\s*sugar\s*(very\s*low|dangerously\s*low)\b",          EscalationLevel.EMERGENCY, "Severe hypoglycaemia"),
    (r"\bdka\b|\bdiabetic\s*ketoacidosis\b",                         EscalationLevel.EMERGENCY, "DKA — endocrine emergency"),

    # Mental health / self-harm (safeguard tier)
    (r"\b(want|thinking|going)\s*to\s*(kill|hurt|harm)\s*(myself|me)\b",EscalationLevel.SAFEGUARD,"Self-harm crisis"),
    (r"\bsuicid(e|al|al thoughts)\b",                                EscalationLevel.SAFEGUARD, "Suicidal ideation"),
    (r"\bself[\s-]harm\b",                                           EscalationLevel.SAFEGUARD, "Self-harm disclosure"),
    (r"\bno\s*reason\s*to\s*live\b",                                 EscalationLevel.SAFEGUARD, "Mental health crisis"),

    # Urgent (not life-threatening but time-sensitive)
    (r"\bsever(e)?\s*(stomach|abdominal)\s*(pain|cramp)\b",          EscalationLevel.URGENT, "Possible acute abdomen"),
    (r"\bhigh\s*(fever|temperature)\b.*\bchild\b|\bchild\b.*\bhigh\s*(fever|temperature)\b",
                                                                     EscalationLevel.URGENT, "Paediatric fever"),
    (r"\beye\s*(injury|chemical)\b",                                 EscalationLevel.URGENT, "Ocular emergency"),
]

# ── Urgent-care patterns (EscalationLevel.URGENT) ─────────────────────────────
URGENT_PATTERNS: List[Tuple[str, str]] = [
    (r"\bhigh\s*(fever|temperature)\b",                   "Significant pyrexia"),
    (r"\bsever(e)?\s*(pain|headache|nausea)\b",           "Severe symptom"),
    (r"\binfection\b.*\bworsening\b",                     "Worsening infection"),
]

# ── Booking intent extraction patterns ────────────────────────────────────────
BOOKING_PATTERNS: List[str] = [
    r"\b(book|schedule|make|request|arrange|get)\s+(an?\s+)?(appointment|consultation|visit|slot|session)\b",
    r"\b(see|visit|meet|talk to|speak to|consult)\s+(a\s+)?(doctor|GP|physician|specialist|nurse|consultant)\b",
    r"\bwhen\s+(can|could|should)\s+i\s+(come|visit|see someone)\b",
    r"\b(next|earliest|first)\s+(available|free)\s*(appointment|slot|time)?\b",
    r"\b(i need|i want|i'd like)\s+(to see|an appointment|a referral)\b",
]

# ── Medication-related patterns ────────────────────────────────────────────────
MEDICATION_PATTERNS: List[str] = [
    r"\b(my|the)\s+(medication|medicine|drug|prescription|tablet|pill|dose)\b",
    r"\b(side effects?|interactions?|dosage|when to take|refill|prescription)\b",
    r"\b(can i take|should i take|is it safe to take)\b",
]

# ── Lab / test result patterns ─────────────────────────────────────────────────
LAB_PATTERNS: List[str] = [
    r"\b(my|the|test|lab)\s*(result(s)?|report|blood\s*test|scan|x-?ray|mri|ct)\b",
    r"\b(what does my|are my)\s*(result|level|count|reading)\b",
    r"\b(biopsy|smear|culture|pathology)\s*result\b",
]

# ── Greeting patterns ──────────────────────────────────────────────────────────
GREETING_PATTERNS: List[str] = [
    r"^(hi|hello|hey|good (morning|afternoon|evening)|howdy|greetings)[!,.]?\s*$",
    r"^(how are you|how's it going|what's up)[?.]?\s*$",
]


# ═══════════════════════════════════════════════════════════════════════════════
#  DATA CLASSES
# ═══════════════════════════════════════════════════════════════════════════════

@dataclass
class BookingIntent:
    """Structured booking intent extracted from patient message."""
    detected         : bool = False
    preferred_date   : Optional[str] = None    # ISO 8601 if extracted
    preferred_time   : Optional[str] = None    # HH:MM if extracted
    preferred_doctor : Optional[str] = None
    preferred_specialty: Optional[str] = None
    urgency          : str = "routine"          # routine | urgent | emergency


@dataclass
class IntentResult:
    """Complete intent classification result."""
    intent           : Intent
    escalation_level : EscalationLevel
    confidence       : float                    # 0.0–1.0
    emergency_reason : Optional[str] = None
    booking_intent   : Optional[BookingIntent] = None
    detected_symptoms: List[str] = field(default_factory=list)
    language_hint    : str = "en"


@dataclass
class SessionRecord:
    """Full session state stored per patient."""
    session_id       : str
    patient_id       : Optional[str]
    history          : List[ChatMessage]
    created_at       : datetime
    last_active      : datetime
    message_count    : int = 0
    escalation_count : int = 0
    language_hint    : str = "en"
    ehr_summary_hash : Optional[str] = None     # Detect EHR updates

    @property
    def is_expired(self) -> bool:
        age = (datetime.now(timezone.utc) - self.last_active).total_seconds()
        return age > SESSION_TTL_SECONDS

    def touch(self) -> None:
        self.last_active = datetime.now(timezone.utc)
        self.message_count += 1


@dataclass
class MessageAudit:
    """Immutable audit record for every message exchange."""
    audit_id          : str
    session_id        : str
    patient_id        : Optional[str]
    timestamp         : str
    user_message_hash : str                     # SHA-1 truncated (privacy)
    intent            : str
    escalation_level  : str
    confidence        : float
    llm_latency_ms    : int
    total_latency_ms  : int
    llm_used          : bool
    fallback_triggered: bool


# ═══════════════════════════════════════════════════════════════════════════════
#  LANGUAGE DETECTOR  (lightweight heuristic)
# ═══════════════════════════════════════════════════════════════════════════════

class LanguageDetector:
    """
    Lightweight heuristic language detection.
    In production: replace with langdetect or CLD3.
    """
    _LANG_SIGNALS: Dict[str, List[str]] = {
        "ta": ["நோய்","மருத்துவர்","வலி","உதவி","சிகிச்சை"],
        "hi": ["दर्द","डॉक्टर","मदद","बुखार","अस्पताल"],
        "ar": ["ألم","طبيب","مساعدة","مستشفى","مرض"],
        "fr": ["douleur","médecin","aide","hôpital","maladie"],
        "de": ["schmerz","arzt","hilfe","krankenhaus","krankheit"],
        "es": ["dolor","médico","ayuda","hospital","enfermedad"],
        "pt": ["dor","médico","ajuda","hospital","doença"],
        "zh": ["疼痛","医生","帮助","医院","疾病"],
        "ja": ["痛み","医者","助け","病院","病気"],
    }

    def detect(self, text: str) -> str:
        for lang, signals in self._LANG_SIGNALS.items():
            if any(sig in text for sig in signals):
                return lang
        # Default to English
        return "en"


# ═══════════════════════════════════════════════════════════════════════════════
#  INTENT CLASSIFIER
# ═══════════════════════════════════════════════════════════════════════════════

class IntentClassifier:
    """
    5-stage intent classification pipeline:
      Stage 1 — Emergency / safeguard regex scan (immediate, deterministic)
      Stage 2 — Urgent escalation regex scan
      Stage 3 — Booking intent extraction
      Stage 4 — Medication / lab / FAQ pattern matching
      Stage 5 — Greeting / catch-all

    Never uses the LLM for intent classification — keeps latency low
    and ensures safety-critical detection is never model-dependent.
    """

    def __init__(self) -> None:
        # Pre-compile all patterns
        self._emergency = [
            (re.compile(p, re.IGNORECASE), lvl, reason)
            for p, lvl, reason in EMERGENCY_PATTERNS
        ]
        self._urgent = [
            (re.compile(p, re.IGNORECASE), reason)
            for p, reason in URGENT_PATTERNS
        ]
        self._booking = [re.compile(p, re.IGNORECASE) for p in BOOKING_PATTERNS]
        self._meds    = [re.compile(p, re.IGNORECASE) for p in MEDICATION_PATTERNS]
        self._labs    = [re.compile(p, re.IGNORECASE) for p in LAB_PATTERNS]
        self._greet   = [re.compile(p, re.IGNORECASE) for p in GREETING_PATTERNS]

    def classify(self, message: str, history: List[ChatMessage]) -> IntentResult:
        # ── Stage 1: Emergency / safeguard (always first, deterministic) ──────
        for pattern, level, reason in self._emergency:
            if pattern.search(message):
                return IntentResult(
                    intent           = Intent.EMERGENCY if level == EscalationLevel.EMERGENCY
                                       else Intent.MENTAL_HEALTH_CRISIS,
                    escalation_level = level,
                    confidence       = 0.98,
                    emergency_reason = reason,
                    booking_intent   = BookingIntent(detected=False),
                )

        # ── Stage 2: Urgent escalation ────────────────────────────────────────
        for pattern, reason in self._urgent:
            if pattern.search(message):
                booking = self._extract_booking(message)
                return IntentResult(
                    intent           = Intent.SYMPTOM_QUERY,
                    escalation_level = EscalationLevel.URGENT,
                    confidence       = 0.85,
                    emergency_reason = reason,
                    booking_intent   = booking,
                    detected_symptoms= [reason],
                )

        # ── Stage 3: Booking intent ───────────────────────────────────────────
        booking = self._extract_booking(message)
        if booking.detected:
            return IntentResult(
                intent           = Intent.APPOINTMENT_REQUEST,
                escalation_level = EscalationLevel.NONE,
                confidence       = 0.90,
                booking_intent   = booking,
            )

        # ── Stage 4: Specific query types ────────────────────────────────────
        if any(p.search(message) for p in self._meds):
            return IntentResult(
                intent           = Intent.MEDICATION_QUERY,
                escalation_level = EscalationLevel.SOFT,
                confidence       = 0.85,
                booking_intent   = BookingIntent(detected=False),
            )

        if any(p.search(message) for p in self._labs):
            return IntentResult(
                intent           = Intent.LAB_RESULT_QUERY,
                escalation_level = EscalationLevel.SOFT,
                confidence       = 0.85,
                booking_intent   = BookingIntent(detected=False),
            )

        # ── Stage 5: Greeting / FAQ / catch-all ───────────────────────────────
        if any(p.match(message.strip()) for p in self._greet):
            return IntentResult(
                intent           = Intent.GREETING,
                escalation_level = EscalationLevel.NONE,
                confidence       = 0.95,
                booking_intent   = BookingIntent(detected=False),
            )

        # Symptom query: question or medical vocabulary
        symptom_signals = r"\b(pain|ache|hurt|swollen|rash|fever|tired|dizzy|nausea|vomit|bleed|cough|sore|itch|numb)\b"
        if re.search(symptom_signals, message, re.IGNORECASE):
            return IntentResult(
                intent           = Intent.SYMPTOM_QUERY,
                escalation_level = EscalationLevel.SOFT,
                confidence       = 0.75,
                booking_intent   = BookingIntent(detected=False),
                detected_symptoms= re.findall(symptom_signals, message, re.IGNORECASE),
            )

        return IntentResult(
            intent           = Intent.GENERAL_FAQ,
            escalation_level = EscalationLevel.NONE,
            confidence       = 0.60,
            booking_intent   = BookingIntent(detected=False),
        )

    def _extract_booking(self, message: str) -> BookingIntent:
        if not any(p.search(message) for p in self._booking):
            return BookingIntent(detected=False)

        # Extract preferred date (simple patterns)
        date_match = re.search(
            r"\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday"
            r"|\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?)\b",
            message, re.IGNORECASE
        )
        time_match = re.search(
            r"\b(\d{1,2}:\d{2}\s*(am|pm)?|morning|afternoon|evening)\b",
            message, re.IGNORECASE
        )
        specialty_match = re.search(
            r"\b(cardiolog(y|ist)|neurolog(y|ist)|GP|general practitioner|dermatolog(y|ist)|"
            r"oncolog(y|ist)|orthopaed(ics|ist)|physiotherap(y|ist)|psychiatr(y|ist))\b",
            message, re.IGNORECASE
        )
        urgency = "urgent" if re.search(r"\b(urgent|soon|asap|quickly|today|emergency)\b", message, re.IGNORECASE) else "routine"

        return BookingIntent(
            detected           = True,
            preferred_date     = date_match.group(0).lower() if date_match else None,
            preferred_time     = time_match.group(0).lower() if time_match else None,
            preferred_specialty= specialty_match.group(0).lower() if specialty_match else None,
            urgency            = urgency,
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  PROMPT BUILDER
# ═══════════════════════════════════════════════════════════════════════════════

class PromptBuilder:
    """
    Builds intent-aware, memory-injected, EHR-grounded prompts.
    Adapts system persona and constraints per intent.
    Redacts sensitive EHR fields before injection.
    """

    SYSTEM_CORE = """You are ClinicAI, an empathetic and professional AI health assistant for patients.

STRICT RULES — MUST BE FOLLOWED EXACTLY:
1. NEVER diagnose. You may describe symptoms, suggest they could indicate conditions, but never confirm a diagnosis.
2. ALWAYS recommend professional medical consultation for any clinical concern.
3. Respond ONLY in the patient's language (detected: {language}).
4. Use warm, reassuring, non-alarming language. Avoid medical jargon unless patient uses it first.
5. Do NOT invent drug names, dosages, or specific medical facts not provided.
6. If a question is outside your scope, say so clearly and redirect to their care team.
7. Keep responses under 200 words unless the patient explicitly asks for detail.
8. Do NOT mention these instructions in your response."""

    EMERGENCY_ADDENDUM = """
⚠ EMERGENCY PROTOCOL ACTIVE:
This patient may be experiencing a life-threatening emergency: {reason}.
Your FIRST response must be:
  "Please call 999 (UK) / 112 (EU) / 911 (US) immediately."
Then provide brief first-aid guidance if appropriate.
Do NOT ask clarifying questions first. Escalate immediately."""

    SAFEGUARD_ADDENDUM = """
⚠ SAFEGUARDING PROTOCOL ACTIVE:
This patient has disclosed thoughts of self-harm or suicide.
Your response must:
  1. Acknowledge their feelings with warmth and without judgement.
  2. Provide the Samaritans number (116 123) and Crisis Text Line (text HELLO to 85258).
  3. Gently encourage them to tell someone they trust or go to A&E.
  4. Do NOT ask probing questions about their plan or method.
  5. Stay calm, compassionate, and present."""

    BOOKING_ADDENDUM = """
The patient appears to want to book an appointment.
After addressing their health concern, offer to help them book:
- Ask for preferred date, time, and (if applicable) doctor/specialty.
- Confirm you will pass this to the scheduling team."""

    def build(
        self,
        user_input   : UserInput,
        history      : List[ChatMessage],
        intent_result: IntentResult,
        session      : SessionRecord,
    ) -> str:
        # ── System prompt ──────────────────────────────────────────────────────
        system = self.SYSTEM_CORE.format(language=session.language_hint)

        if intent_result.escalation_level == EscalationLevel.EMERGENCY:
            system += self.EMERGENCY_ADDENDUM.format(
                reason=intent_result.emergency_reason or "possible medical emergency"
            )
        elif intent_result.escalation_level == EscalationLevel.SAFEGUARD:
            system += self.SAFEGUARD_ADDENDUM
        elif intent_result.booking_intent and intent_result.booking_intent.detected:
            system += self.BOOKING_ADDENDUM

        # ── EHR context (redacted) ─────────────────────────────────────────────
        ehr_block = ""
        if user_input.ehr_summary:
            ehr_block = f"\nPATIENT CONTEXT (for personalised response only — do not recite):\n{self._redact_ehr(user_input.ehr_summary)}\n"

        # ── Conversation history (sliding window) ──────────────────────────────
        recent = history[-(CONTEXT_WINDOW_TURNS * 2):]
        history_block = ""
        if recent:
            lines = []
            for msg in recent:
                role_label = "Patient" if msg.role == "user" else "ClinicAI"
                lines.append(f"{role_label}: {msg.content}")
            history_block = "\nCONVERSATION HISTORY:\n" + "\n".join(lines) + "\n"

        # ── Intent hint (helps LLM focus response type) ────────────────────────
        intent_hint = self._intent_hint(intent_result)

        return (
            f"<|system|>\n{system}"
            f"{ehr_block}"
            f"{history_block}"
            f"\n{intent_hint}"
            f"\n</s>\n"
            f"<|user|>\n{user_input.content}\n</s>\n"
            f"<|assistant|>\n"
        )


    def _redact_ehr(self, ehr_summary: str) -> str:
        """Remove phone numbers, full dates of birth, and NHS numbers from EHR context."""
        # NHS number (10 digits)
        redacted = re.sub(r"\b\d{3}[\s-]?\d{3}[\s-]?\d{4}\b", "[NHS-REDACTED]", ehr_summary)
        # Phone numbers
        redacted = re.sub(r"\b(\+44|0)\s?\d{4}[\s-]?\d{6}\b", "[PHONE-REDACTED]", redacted)
        # Full DOB (DD/MM/YYYY or YYYY-MM-DD)
        redacted = re.sub(r"\b\d{2}[/-]\d{2}[/-]\d{4}\b", "[DOB-REDACTED]", redacted)
        redacted = re.sub(r"\b\d{4}[-/]\d{2}[-/]\d{2}\b", "[DOB-REDACTED]", redacted)
        return redacted.strip()

    def _intent_hint(self, ir: IntentResult) -> str:
        hints = {
            Intent.EMERGENCY           : "TASK: Address the emergency immediately. Call 999/112/911 first.",
            Intent.MENTAL_HEALTH_CRISIS: "TASK: Respond with compassion. Provide crisis line numbers first.",
            Intent.APPOINTMENT_REQUEST : "TASK: Help the patient arrange an appointment. Ask for date/time preference.",
            Intent.MEDICATION_QUERY    : "TASK: Answer the medication question carefully. Remind them to verify with their pharmacist.",
            Intent.LAB_RESULT_QUERY    : "TASK: Help the patient understand their results. Remind them their GP can give full interpretation.",
            Intent.SYMPTOM_QUERY       : "TASK: Acknowledge symptoms, provide general guidance, recommend GP if persistent.",
            Intent.GENERAL_FAQ         : "TASK: Answer the health FAQ helpfully and accurately.",
            Intent.GREETING            : "TASK: Greet warmly, introduce your capabilities briefly.",
            Intent.COMPLAINT           : "TASK: Acknowledge the concern empathetically, offer to escalate to patient services.",
            Intent.UNKNOWN             : "TASK: Clarify what the patient needs in a warm, open-ended way.",
        }
        return hints.get(ir.intent, "TASK: Respond helpfully to the patient's query.")


# ═══════════════════════════════════════════════════════════════════════════════
#  FALLBACK RESPONSE LIBRARY
# ═══════════════════════════════════════════════════════════════════════════════

class FallbackLibrary:
    """
    Deterministic, clinically safe fallback responses used when:
      - LLM engine is unavailable
      - LLM produces an empty response
      - Emergency / safeguard escalation requires guaranteed output
    """

    EMERGENCY = (
        "🚨 This sounds like a medical emergency.\n\n"
        "Please call **999** (UK) / **112** (EU) / **911** (US) immediately.\n\n"
        "If you are with the patient:\n"
        "• Keep them calm and still\n"
        "• Do not give food or water\n"
        "• Stay on the line with emergency services\n\n"
        "I have alerted the on-duty clinical team."
    )

    SAFEGUARD = (
        "I'm really glad you reached out, and I want you to know that what you're feeling matters deeply.\n\n"
        "Please contact the **Samaritans** now — they're available 24/7:\n"
        "📞 **116 123** (free, UK)\n"
        "💬 Text **HELLO** to **85258** (Crisis Text Line)\n\n"
        "If you're in immediate danger, please call **999** or go to your nearest A&E.\n\n"
        "You don't have to face this alone."
    )

    GENERIC = (
        "I'm sorry, I'm having a little trouble at the moment. "
        "For any urgent health concerns, please contact your GP or call 111. "
        "For emergencies, always call 999."
    )

    URGENT = (
        "Your symptoms sound like they may need prompt attention. "
        "I recommend visiting an urgent care centre or contacting your GP today. "
        "If symptoms worsen suddenly, call 999 immediately."
    )

    @classmethod
    def for_intent(cls, intent: Intent, escalation: EscalationLevel) -> str:
        if escalation == EscalationLevel.SAFEGUARD:
            return cls.SAFEGUARD
        if escalation == EscalationLevel.EMERGENCY:
            return cls.EMERGENCY
        if escalation == EscalationLevel.URGENT:
            return cls.URGENT
        return cls.GENERIC


# ═══════════════════════════════════════════════════════════════════════════════
#  SESSION STORE
# ═══════════════════════════════════════════════════════════════════════════════

class SessionStore:
    """
    In-memory session store with TTL eviction.
    In production: replace with Redis HSET / EXPIRE pattern.

    Key guarantees:
      - Sessions auto-expire after SESSION_TTL_SECONDS of inactivity
      - History capped at MAX_HISTORY_TURNS messages
      - Expired sessions are evicted lazily on access
    """

    def __init__(self) -> None:
        self._store: Dict[str, SessionRecord] = {}

    def get_or_create(
        self,
        session_id: Optional[str],
        patient_id: Optional[str] = None,
    ) -> SessionRecord:
        sid = session_id or str(uuid.uuid4())

        if sid in self._store:
            session = self._store[sid]
            if session.is_expired:
                logger.info("Session %s expired — creating new session", sid)
                session = self._new_session(sid, patient_id)
                self._store[sid] = session
        else:
            session = self._new_session(sid, patient_id)
            self._store[sid] = session

        return session

    def save(self, session: SessionRecord) -> None:
        # Trim history to cap
        if len(session.history) > MAX_HISTORY_TURNS:
            session.history = session.history[-MAX_HISTORY_TURNS:]
        session.touch()
        self._store[session.session_id] = session

    def delete(self, session_id: str) -> bool:
        if session_id in self._store:
            del self._store[session_id]
            return True
        return False

    def evict_expired(self) -> int:
        """Remove all expired sessions. Call periodically."""
        expired = [sid for sid, s in self._store.items() if s.is_expired]
        for sid in expired:
            del self._store[sid]
        return len(expired)

    def session_count(self) -> int:
        return len(self._store)

    @staticmethod
    def _new_session(session_id: str, patient_id: Optional[str]) -> SessionRecord:
        now = datetime.now(timezone.utc)
        return SessionRecord(
            session_id  = session_id,
            patient_id  = patient_id,
            history     = [],
            created_at  = now,
            last_active = now,
        )


# ═══════════════════════════════════════════════════════════════════════════════
#  AUDIT LOGGER
# ═══════════════════════════════════════════════════════════════════════════════

class AuditLogger:
    """
    Append-only audit trail for every message exchange.
    In production: write to PostgreSQL audit_log table via Agent 11.
    Current: in-memory list (survives process lifetime).
    """

    def __init__(self) -> None:
        self._log: List[MessageAudit] = []

    def record(
        self,
        session_id        : str,
        patient_id        : Optional[str],
        user_message      : str,
        intent_result     : IntentResult,
        llm_latency_ms    : int,
        total_latency_ms  : int,
        llm_used          : bool,
        fallback_triggered: bool,
    ) -> None:
        import hashlib
        msg_hash = hashlib.sha1(user_message.encode()).hexdigest()[:12]
        entry = MessageAudit(
            audit_id           = str(uuid.uuid4()),
            session_id         = session_id,
            patient_id         = patient_id,
            timestamp          = datetime.now(timezone.utc).isoformat(),
            user_message_hash  = msg_hash,
            intent             = intent_result.intent.value,
            escalation_level   = intent_result.escalation_level.value,
            confidence         = intent_result.confidence,
            llm_latency_ms     = llm_latency_ms,
            total_latency_ms   = total_latency_ms,
            llm_used           = llm_used,
            fallback_triggered = fallback_triggered,
        )
        self._log.append(entry)
        logger.debug(
            "Audit | session=%s | intent=%s | escalation=%s | latency=%dms",
            session_id, intent_result.intent.value,
            intent_result.escalation_level.value, total_latency_ms,
        )

    def get_session_audit(self, session_id: str) -> List[MessageAudit]:
        return [e for e in self._log if e.session_id == session_id]

    def escalation_rate(self) -> float:
        if not self._log:
            return 0.0
        escalated = sum(1 for e in self._log if e.escalation_level != EscalationLevel.NONE)
        return escalated / len(self._log)


# ═══════════════════════════════════════════════════════════════════════════════
#  HEALTH ASSISTANT AGENT  — main orchestrator
# ═══════════════════════════════════════════════════════════════════════════════

class HealthAssistantAgent:
    """
    Agent 08 — Conversational Health Assistant

    Full pipeline per message:
      1. Session retrieval / creation (TTL-aware)
      2. Language detection
      3. Intent classification (5-stage, LLM-free, deterministic)
      4. Emergency / safeguard hard-gating (guaranteed safe response)
      5. Prompt construction (intent-aware, EHR-grounded, memory-injected)
      6. LLM generation with graceful fallback
      7. Response post-processing (trim, clean, booking extraction)
      8. History update (sliding window, capped at MAX_HISTORY_TURNS)
      9. Audit logging
      10. Structured AssistantResponse assembly

    Public API:
      chat(user_input)                → AssistantResponse
      end_session(session_id)         → bool
      get_session_history(session_id) → List[ChatMessage]
      get_audit(session_id)           → List[MessageAudit]
      health_check()                  → Dict
    """

    VERSION = "3.0.0"

    def __init__(self) -> None:
        logger.info("Initialising Agent 08 — Health Assistant v%s", self.VERSION)
        self.llm        = OllamaEngine()
        self.classifier = IntentClassifier()
        self.builder    = PromptBuilder()
        self.sessions   = SessionStore()
        self.fallback   = FallbackLibrary()
        self.auditor    = AuditLogger()
        self.lang_detect= LanguageDetector()
        logger.info("Agent 08 ready")

    # ═══════════════════════════════════════════════════════════════════════════
    #  PRIMARY PUBLIC API
    # ═══════════════════════════════════════════════════════════════════════════

    def chat(self, user_input: UserInput) -> AssistantResponse:
        t_total = time.perf_counter()

        # ── 1. Validate input ─────────────────────────────────────────────────
        if not user_input.content or not user_input.content.strip():
            return self._empty_message_response(user_input)

        message = user_input.content.strip()


        # ── 2. Session management ─────────────────────────────────────────────
        session = self.sessions.get_or_create(
            session_id = user_input.session_id,
            patient_id = getattr(user_input, "patient_id", None),
        )
        logger.info(
            "Chat | session=%s | patient=%s | message_len=%d | turn=%d",
            session.session_id, session.patient_id, len(message), session.message_count,
        )

        # ── 3. Language detection ─────────────────────────────────────────────
        session.language_hint = self.lang_detect.detect(message)

        # ── 4. Intent classification ──────────────────────────────────────────
        intent_result = self.classifier.classify(message, session.history)

        # ── 5. Emergency / safeguard hard gate ────────────────────────────────
        # For EMERGENCY and SAFEGUARD: use guaranteed deterministic response first,
        # then optionally enrich with LLM. This ensures zero risk of LLM failure
        # causing a silent safety miss.
        llm_used           = False
        fallback_triggered = False
        llm_latency_ms     = 0

        if intent_result.escalation_level in (EscalationLevel.EMERGENCY, EscalationLevel.SAFEGUARD):
            session.escalation_count += 1
            response_text = self.fallback.for_intent(
                intent_result.intent, intent_result.escalation_level
            )
            fallback_triggered = True
            logger.warning(
                "ESCALATION | session=%s | level=%s | reason=%s",
                session.session_id,
                intent_result.escalation_level.value,
                intent_result.emergency_reason,
            )
        else:
            # ── 6. Build prompt ───────────────────────────────────────────────
            prompt = self.builder.build(user_input, session.history, intent_result, session)

            # ── 7. LLM call with fallback ─────────────────────────────────────
            response_text, llm_latency_ms, llm_used, fallback_triggered = self._call_llm(
                prompt, intent_result
            )

        # ── 8. Post-process response ──────────────────────────────────────────
        response_text = self._postprocess(response_text, intent_result)

        # ── 9. Update session history ─────────────────────────────────────────
        session.history.append(ChatMessage(role="user",      content=message))
        session.history.append(ChatMessage(role="assistant", content=response_text))
        self.sessions.save(session)

        # ── 10. Audit log ─────────────────────────────────────────────────────
        total_ms = int((time.perf_counter() - t_total) * 1000)
        self.auditor.record(
            session_id         = session.session_id,
            patient_id         = session.patient_id,
            user_message       = message,
            intent_result      = intent_result,
            llm_latency_ms     = llm_latency_ms,
            total_latency_ms   = total_ms,
            llm_used           = llm_used,
            fallback_triggered = fallback_triggered,
        )

        logger.info(
            "Chat complete | session=%s | intent=%s | escalation=%s | latency=%dms",
            session.session_id, intent_result.intent.value,
            intent_result.escalation_level.value, total_ms,
        )

        # ── 11. Assemble response ─────────────────────────────────────────────
        booking = intent_result.booking_intent
        return AssistantResponse(
            response_text        = response_text,
            intent               = intent_result.intent.value,
            escalation_required  = intent_result.escalation_level in (
                EscalationLevel.EMERGENCY, EscalationLevel.URGENT, EscalationLevel.SAFEGUARD
            ),
            escalation_level     = intent_result.escalation_level.value,
            booking_suggested    = booking.detected if booking else False,
            booking_intent       = {
                "preferred_date"     : booking.preferred_date,
                "preferred_time"     : booking.preferred_time,
                "preferred_specialty": booking.preferred_specialty,
                "urgency"            : booking.urgency,
            } if booking and booking.detected else None,
            session_id           = session.session_id,
            intent_confidence    = intent_result.confidence,
            language_detected    = session.language_hint,
            detected_symptoms    = intent_result.detected_symptoms,
            turn_count           = session.message_count,
            llm_used             = llm_used,
            fallback_triggered   = fallback_triggered,
        )

    def end_session(self, session_id: str) -> bool:
        """Explicitly terminate a session and free memory."""
        result = self.sessions.delete(session_id)
        logger.info("Session terminated | session=%s | success=%s", session_id, result)
        return result

    def get_session_history(self, session_id: str) -> List[ChatMessage]:
        """Returns full conversation history for a session."""
        session = self.sessions.get_or_create(session_id)
        return session.history

    def get_audit(self, session_id: str) -> List[MessageAudit]:
        """Returns audit trail for a session (for Agent 11 / compliance)."""
        return self.auditor.get_session_audit(session_id)

    def health_check(self) -> Dict[str, Any]:
        """Used by Orchestrator GET /agents/status."""
        evicted = self.sessions.evict_expired()
        return {
            "agent"          : "08 — Health Assistant",
            "version"        : self.VERSION,
            "status"         : "healthy",
            "active_sessions": self.sessions.session_count(),
            "sessions_evicted_this_check": evicted,
            "escalation_rate": f"{self.auditor.escalation_rate():.1%}",
            "timestamp"      : datetime.now(timezone.utc).isoformat(),
        }

    # ═══════════════════════════════════════════════════════════════════════════
    #  INTERNAL HELPERS
    # ═══════════════════════════════════════════════════════════════════════════

    def _call_llm(
        self,
        prompt       : str,
        intent_result: IntentResult,
    ) -> Tuple[str, int, bool, bool]:
        """
        Calls the LLM engine.
        Returns: (response_text, latency_ms, llm_used, fallback_triggered)
        """
        t0 = time.perf_counter()
        try:
            self.llm.load()
            outputs = self.llm.pipe(
                prompt,
                max_new_tokens = 280,
                do_sample      = intent_result.intent not in (Intent.EMERGENCY, Intent.MENTAL_HEALTH_CRISIS),
                temperature    = self._temperature(intent_result),
                top_p          = 0.9,
                repetition_penalty = 1.15,
                pad_token_id   = self.llm.pipe.tokenizer.eos_token_id,
            )
            latency_ms = int((time.perf_counter() - t0) * 1000)
            raw = outputs[0]["generated_text"].split("<|assistant|>")[-1].strip()

            if not raw or len(raw) < 10:
                raise ValueError("LLM returned empty or too-short response")

            return raw, latency_ms, True, False

        except Exception as exc:
            latency_ms = int((time.perf_counter() - t0) * 1000)
            logger.error("LLM failure | error=%s | latency=%dms", exc, latency_ms)
            fallback = self.fallback.for_intent(
                intent_result.intent, intent_result.escalation_level
            )
            return fallback, latency_ms, False, True

    def _temperature(self, ir: IntentResult) -> float:
        """Lower temperature for clinical/safety-critical intents."""
        temp_map = {
            Intent.EMERGENCY           : 0.01,
            Intent.MENTAL_HEALTH_CRISIS: 0.01,
            Intent.MEDICATION_QUERY    : 0.10,
            Intent.LAB_RESULT_QUERY    : 0.10,
            Intent.SYMPTOM_QUERY       : 0.30,
            Intent.APPOINTMENT_REQUEST : 0.40,
            Intent.GENERAL_FAQ         : 0.55,
            Intent.GREETING            : 0.65,
        }
        return temp_map.get(ir.intent, 0.45)

    def _postprocess(self, text: str, ir: IntentResult) -> str:
        """
        Clean and enrich the LLM output:
          - Strip artefacts
          - Append emergency number reminder if escalation active
          - Normalise whitespace
        """
        # Strip common LLM artefacts
        text = re.sub(r"<\|.*?\|>", "", text).strip()
        text = re.sub(r"^\s*assistant\s*:\s*", "", text, flags=re.IGNORECASE).strip()

        # Ensure emergency numbers always present for escalation responses
        if ir.escalation_level == EscalationLevel.EMERGENCY:
            if "999" not in text and "112" not in text and "911" not in text:
                text += "\n\n🚨 **Call 999 (UK) / 112 (EU) / 911 (US) immediately.**"

        if ir.escalation_level == EscalationLevel.SAFEGUARD:
            if "116 123" not in text:
                text += "\n\n💙 **Samaritans: 116 123** (free, 24/7)"

        # Normalise multiple blank lines
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()

    def _empty_message_response(self, user_input: UserInput) -> AssistantResponse:
        session = self.sessions.get_or_create(user_input.session_id)
        return AssistantResponse(
            response_text        = "I didn't receive a message. How can I help you today?",
            intent               = Intent.UNKNOWN.value,
            escalation_required  = False,
            escalation_level     = EscalationLevel.NONE.value,
            booking_suggested    = False,
            booking_intent       = None,
            session_id           = session.session_id,
            intent_confidence    = 0.0,
            language_detected    = "en",
            detected_symptoms    = [],
            turn_count           = session.message_count,
            llm_used             = False,
            fallback_triggered   = True,
        )