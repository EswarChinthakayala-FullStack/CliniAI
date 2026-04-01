"""
Agent-07: Pharmacy Oracle — Medication Intelligence Engine
Manages prescription adherence, interaction detection, refill forecasting,
and LLM-driven patient counselling / clinical adjustment recommendations.
"""

from __future__ import annotations

import logging
import os
import sys
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from typing import Any

from .models import (
    AdherenceRecord,
    MedicationAnalysis,
    MedicationReport,
    Prescription,
)

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Constants & Thresholds
# ─────────────────────────────────────────────────────────────────────────────

class AdherenceTier(str, Enum):
    OPTIMAL    = "optimal"      # >= 90 %
    ADEQUATE   = "adequate"     # >= 75 %
    AT_RISK    = "at_risk"      # >= 50 %
    CRITICAL   = "critical"     # <  50 %


ADHERENCE_THRESHOLDS: dict[AdherenceTier, float] = {
    AdherenceTier.OPTIMAL:   90.0,
    AdherenceTier.ADEQUATE:  75.0,
    AdherenceTier.AT_RISK:   50.0,
    AdherenceTier.CRITICAL:   0.0,
}

REFILL_WARN_DOSES     = 7    # days-equivalent doses before warning
REFILL_URGENT_DOSES   = 3    # trigger urgent flag
LLM_MAX_TOKENS        = 400
LLM_TEMPERATURE       = 0.35  # tighter for clinical output


# ─────────────────────────────────────────────────────────────────────────────
# Internal Data Structures
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class AdherenceMetrics:
    medication_name: str
    total_doses:     int
    taken_doses:     int
    missed_doses:    int
    score:           float          # 0–100
    tier:            AdherenceTier
    streak_days:     int = 0        # consecutive days taken
    last_taken:      datetime | None = None


@dataclass
class RefillAlert:
    medication_name: str
    remaining_doses: int
    urgency:         str            # "warning" | "urgent"
    estimated_runout: datetime | None = None


@dataclass
class InteractionFlag:
    drug_a:      str
    drug_b:      str
    severity:    str                # "mild" | "moderate" | "severe"
    description: str


@dataclass
class AnalysisContext:
    """Aggregated intermediate data passed between analysis stages."""
    report:               MedicationReport
    adherence_metrics:    dict[str, AdherenceMetrics]  = field(default_factory=dict)
    refill_alerts:        list[RefillAlert]             = field(default_factory=list)
    interaction_flags:    list[InteractionFlag]         = field(default_factory=list)
    side_effect_flags:    list[str]                     = field(default_factory=list)
    adjustment_recs:      list[str]                     = field(default_factory=list)


# ─────────────────────────────────────────────────────────────────────────────
# Known Interaction Table (extend as needed / replace with DB lookup)
# ─────────────────────────────────────────────────────────────────────────────

KNOWN_INTERACTIONS: list[tuple[str, str, str, str]] = [
    ("lisinopril",   "ibuprofen",    "moderate", "NSAIDs may blunt ACE-inhibitor effect and worsen renal function."),
    ("lisinopril",   "potassium",    "moderate", "Concomitant potassium supplementation raises hyperkalaemia risk."),
    ("metformin",    "alcohol",      "moderate", "Increased risk of lactic acidosis."),
    ("warfarin",     "aspirin",      "severe",   "Additive anticoagulation; significant bleeding risk."),
    ("warfarin",     "ibuprofen",    "severe",   "NSAIDs increase anticoagulant effect and GI bleed risk."),
    ("simvastatin",  "clarithromycin","severe",  "CYP3A4 inhibition raises simvastatin AUC; myopathy risk."),
    ("metoprolol",   "verapamil",    "severe",   "Additive AV-nodal blockade; bradycardia / heart block risk."),
    ("clopidogrel",  "omeprazole",   "moderate", "CYP2C19 inhibition may reduce clopidogrel antiplatelet effect."),
]


# ─────────────────────────────────────────────────────────────────────────────
# Agent-07: Pharmacy Oracle
# ─────────────────────────────────────────────────────────────────────────────

class MedicationManager:
    """
    Agent-07 Pharmacy Oracle.

    Pipeline:
        1. Compute per-medication adherence metrics & tiers
        2. Forecast refill windows and emit urgency alerts
        3. Screen active prescriptions for known drug interactions
        4. Collect and de-duplicate reported side-effect flags
        5. Generate rule-based clinical adjustment recommendations
        6. Invoke LLM for patient-facing counselling summary (async-safe)
        7. Package results into a structured MedicationAnalysis
    """

    def __init__(self) -> None:
        self.llm = OllamaEngine()
        self._llm_loaded = False

    # ── Public entry point ────────────────────────────────────────────────────

    def analyze(self, report: MedicationReport, patient_name: str | None = None) -> MedicationAnalysis:
        """Run the full medication intelligence pipeline and return analysis."""
        logger.info("[Agent-07] Starting medication analysis for patient %s", report.patient_id)

        ctx = AnalysisContext(report=report)

        self._compute_adherence(ctx)
        self._compute_refill_alerts(ctx)
        self._screen_interactions(ctx)
        self._collect_side_effects(ctx)
        self._generate_clinical_adjustments(ctx)

        patient_instructions = self._generate_patient_counselling(ctx, patient_name=patient_name)

        return MedicationAnalysis(
            patient_id               = report.patient_id,
            adherence_scores         = {k: v.score for k, v in ctx.adherence_metrics.items()},
            adherence_metadata       = self._build_adherence_metadata(ctx),
            side_effect_flags        = ctx.side_effect_flags,
            refill_reminders         = self._format_refill_reminders(ctx),
            interaction_warnings     = self._format_interaction_warnings(ctx),
            patient_instructions     = patient_instructions,
            adjustment_recommendations = ctx.adjustment_recs,
        )

    # ── Stage 1: Adherence Computation ───────────────────────────────────────

    def _compute_adherence(self, ctx: AnalysisContext) -> None:
        for rx in ctx.report.prescriptions:
            name    = rx.medication_name
            history = [h for h in ctx.report.adherence_history if h.medication_name == name]

            if not history:
                ctx.adherence_metrics[name] = AdherenceMetrics(
                    medication_name = name,
                    total_doses     = 0,
                    taken_doses     = 0,
                    missed_doses    = 0,
                    score           = 0.0,
                    tier            = AdherenceTier.CRITICAL,
                )
                continue

            taken       = [h for h in history if h.status == "Taken"]
            taken_count = len(taken)
            total_count = len(history)
            score       = (taken_count / total_count) * 100

            streak  = self._calculate_streak(history)
            last_dt = max((h.date for h in taken), default=None) if taken else None

            ctx.adherence_metrics[name] = AdherenceMetrics(
                medication_name = name,
                total_doses     = total_count,
                taken_doses     = taken_count,
                missed_doses    = total_count - taken_count,
                score           = round(score, 1),
                tier            = self._score_to_tier(score),
                streak_days     = streak,
                last_taken      = last_dt,
            )

        logger.debug("[Agent-07] Adherence computed: %s", ctx.adherence_metrics)

    @staticmethod
    def _score_to_tier(score: float) -> AdherenceTier:
        if score >= ADHERENCE_THRESHOLDS[AdherenceTier.OPTIMAL]:
            return AdherenceTier.OPTIMAL
        if score >= ADHERENCE_THRESHOLDS[AdherenceTier.ADEQUATE]:
            return AdherenceTier.ADEQUATE
        if score >= ADHERENCE_THRESHOLDS[AdherenceTier.AT_RISK]:
            return AdherenceTier.AT_RISK
        return AdherenceTier.CRITICAL

    @staticmethod
    def _calculate_streak(history: list[AdherenceRecord]) -> int:
        """Count the number of consecutive most-recent 'Taken' records."""
        streak = 0
        for record in sorted(history, key=lambda h: h.date, reverse=True):
            if record.status == "Taken":
                streak += 1
            else:
                break
        return streak

    # ── Stage 2: Refill Forecasting ──────────────────────────────────────────

    def _compute_refill_alerts(self, ctx: AnalysisContext) -> None:
        today = datetime.utcnow().date()

        for rx in ctx.report.prescriptions:
            remaining = rx.remaining_doses
            if remaining <= 0:
                continue

            # Estimate run-out date from daily frequency
            daily_doses    = self._daily_dose_count(rx.frequency)
            days_remaining = int(remaining / daily_doses) if daily_doses else remaining
            runout_date    = today + timedelta(days=days_remaining)

            if remaining <= REFILL_URGENT_DOSES:
                ctx.refill_alerts.append(RefillAlert(
                    medication_name   = rx.medication_name,
                    remaining_doses   = remaining,
                    urgency           = "urgent",
                    estimated_runout  = datetime.combine(runout_date, datetime.min.time()),
                ))
            elif remaining <= REFILL_WARN_DOSES:
                ctx.refill_alerts.append(RefillAlert(
                    medication_name   = rx.medication_name,
                    remaining_doses   = remaining,
                    urgency           = "warning",
                    estimated_runout  = datetime.combine(runout_date, datetime.min.time()),
                ))

    @staticmethod
    def _daily_dose_count(frequency: str) -> float:
        """Map a frequency string to approximate daily doses."""
        freq = frequency.lower()
        if "twice" in freq or "bid" in freq or "b.i.d" in freq:
            return 2.0
        if "three" in freq or "tid" in freq or "t.i.d" in freq:
            return 3.0
        if "four" in freq or "qid" in freq or "q.i.d" in freq:
            return 4.0
        if "every 8" in freq:
            return 3.0
        if "every 12" in freq:
            return 2.0
        if "every 6" in freq:
            return 4.0
        return 1.0  # default: once daily

    # ── Stage 3: Drug Interaction Screening ──────────────────────────────────

    def _screen_interactions(self, ctx: AnalysisContext) -> None:
        active_meds = [rx.medication_name.lower() for rx in ctx.report.prescriptions]
        checked: set[frozenset[str]] = set()

        for drug_a, drug_b, severity, description in KNOWN_INTERACTIONS:
            pair = frozenset({drug_a, drug_b})
            if pair in checked:
                continue
            if drug_a in active_meds and drug_b in active_meds:
                ctx.interaction_flags.append(InteractionFlag(
                    drug_a      = drug_a.title(),
                    drug_b      = drug_b.title(),
                    severity    = severity,
                    description = description,
                ))
                checked.add(pair)

        if ctx.interaction_flags:
            logger.warning(
                "[Agent-07] %d interaction(s) detected for patient %s",
                len(ctx.interaction_flags),
                ctx.report.patient_id,
            )

    # ── Stage 4: Side Effect Collection ──────────────────────────────────────

    def _collect_side_effects(self, ctx: AnalysisContext) -> None:
        seen: set[str] = set()
        for effect in (ctx.report.reported_side_effects or []):
            normalised = effect.strip().lower()
            if normalised not in seen:
                ctx.side_effect_flags.append(effect.strip())
                seen.add(normalised)

    # ── Stage 5: Clinical Adjustment Recommendations ─────────────────────────

    def _generate_clinical_adjustments(self, ctx: AnalysisContext) -> None:
        recs = ctx.adjustment_recs

        # Adherence-based recommendations
        for name, metrics in ctx.adherence_metrics.items():
            rx = next((r for r in ctx.report.prescriptions if r.medication_name == name), None)
            if metrics.tier == AdherenceTier.CRITICAL and rx and rx.is_critical:
                recs.append(
                    f"[URGENT] {name}: Adherence at {metrics.score:.0f}% — critical medication. "
                    f"Schedule immediate patient counselling and review barriers to compliance."
                )
            elif metrics.tier == AdherenceTier.AT_RISK:
                recs.append(
                    f"[REVIEW] {name}: Adherence {metrics.score:.0f}% — consider blister packaging, "
                    f"dose simplification, or reminder system."
                )
            elif metrics.tier == AdherenceTier.OPTIMAL and metrics.streak_days >= 14:
                recs.append(
                    f"[NOTE] {name}: Excellent adherence ({metrics.score:.0f}%, {metrics.streak_days}-day streak). "
                    f"Continue current regimen."
                )

        # Side-effect-triggered recommendations
        if ctx.side_effect_flags:
            recs.append(
                f"[REVIEW] Side effects reported: {', '.join(ctx.side_effect_flags)}. "
                f"Evaluate for dose reduction, formulation change, or therapeutic substitution."
            )

        # Interaction-triggered recommendations
        for flag in ctx.interaction_flags:
            severity_tag = "[URGENT]" if flag.severity == "severe" else "[CAUTION]"
            recs.append(
                f"{severity_tag} Drug interaction — {flag.drug_a} + {flag.drug_b} "
                f"({flag.severity}): {flag.description}"
            )

        # Imminent refill recommendations
        for alert in ctx.refill_alerts:
            if alert.urgency == "urgent":
                recs.append(
                    f"[URGENT] {alert.medication_name}: Only {alert.remaining_doses} dose(s) remaining. "
                    f"Process refill immediately."
                )

    # ── Stage 6: LLM Patient Counselling ─────────────────────────────────────

    def _generate_patient_counselling(self, ctx: AnalysisContext, patient_name: str | None = None) -> str:
        """
        Construct a structured prompt and invoke the LLM to produce
        a patient-friendly medication counselling summary.
        """
        meds_block = "\n".join(
            f"  • {rx.medication_name} {rx.dosage} — {rx.frequency}"
            for rx in ctx.report.prescriptions
        )

        adherence_block = "\n".join(
            f"  • {name}: {m.score:.0f}% ({m.tier.value}, streak {m.streak_days}d)"
            for name, m in ctx.adherence_metrics.items()
        )

        concerns_block = (
            ", ".join(ctx.side_effect_flags) if ctx.side_effect_flags else "None reported"
        )

        low_adherence_meds = [
            name for name, m in ctx.adherence_metrics.items()
            if m.tier in (AdherenceTier.AT_RISK, AdherenceTier.CRITICAL)
        ]

        refill_block = (
            ", ".join(a.medication_name for a in ctx.refill_alerts) if ctx.refill_alerts else "None"
        )

        system_prompt = (
            "You are Agent-07, an empathetic clinical pharmacist AI. "
            "Produce a concise, professional, and patient-friendly medication counselling note. "
            f"Always begin the note by greeting the patient by name (Dear {patient_name or 'Patient'},). "
            "Address them throughout the note empathetically. "
            "Structure your response logically: "
            "(1) Brief personalised encouragement (1–2 sentences). "
            "(2) Practical, plain-language instructions for each medication. "
            "(3) Gentle guidance if adherence is low or doses were missed. "
            "(4) One simple safety reminder. "
            "Sign off at the end as 'Yours in health, Agent-07 Pharmacy Specialist'. "
            "Avoid clinical jargon and LLM placeholders. total length < 250 words. "
            "YOUR ENTIRE RESPONSE MUST BE IN ENGLISH."
        )

        user_prompt = (
            f"Current medications:\n{meds_block}\n\n"
            f"Adherence summary:\n{adherence_block}\n\n"
            f"Reported side effects: {concerns_block}\n"
            f"Medications with low adherence: {', '.join(low_adherence_meds) or 'None'}\n"
            f"Medications needing refill soon: {refill_block}"
        )

        full_prompt = (
            f"<|system|>\n{system_prompt}\n</s>\n"
            f"<|user|>\n{user_prompt}\n</s>\n"
            f"<|assistant|>\n"
        )

        try:
            self._ensure_llm_loaded()
            outputs = self.llm.pipe(
                full_prompt,
                max_new_tokens  = LLM_MAX_TOKENS,
                do_sample       = True,
                temperature     = LLM_TEMPERATURE,
                top_p           = 0.9,
                repetition_penalty = 1.15,
                pad_token_id    = self.llm.pipe.tokenizer.eos_token_id,
            )
            raw = outputs[0]["generated_text"]
            return raw.split("<|assistant|>")[-1].strip()

        except Exception as exc:  # noqa: BLE001
            logger.error("[Agent-07] LLM counselling generation failed: %s", exc, exc_info=True)
            return self._fallback_counselling(ctx)

    def _ensure_llm_loaded(self) -> None:
        if not self._llm_loaded:
            self.llm.load()
            self._llm_loaded = True

    @staticmethod
    def _fallback_counselling(ctx: AnalysisContext) -> str:
        """Rule-based fallback when LLM is unavailable."""
        lines = [
            "Please continue taking your medications exactly as prescribed.",
            "",
            "Your current medications:",
        ]
        for rx in ctx.report.prescriptions:
            lines.append(f"  • {rx.medication_name} {rx.dosage} — {rx.frequency}")

        if ctx.side_effect_flags:
            lines.append("")
            lines.append(
                f"You have reported: {', '.join(ctx.side_effect_flags)}. "
                "Please contact your care team before making any changes."
            )

        low = [n for n, m in ctx.adherence_metrics.items() if m.score < 75]
        if low:
            lines.append("")
            lines.append(
                f"Reminder: Please try not to miss doses of {', '.join(low)}. "
                "If you are struggling, speak with your pharmacist."
            )

        lines.append("")
        lines.append("If you experience any new or worsening symptoms, contact your doctor promptly.")
        return "\n".join(lines)

    # ── Output Formatters ─────────────────────────────────────────────────────

    @staticmethod
    def _format_refill_reminders(ctx: AnalysisContext) -> list[str]:
        reminders = []
        for alert in sorted(ctx.refill_alerts, key=lambda a: a.remaining_doses):
            runout_str = (
                alert.estimated_runout.strftime("%d %b %Y")
                if alert.estimated_runout else "soon"
            )
            tag = "⚠ URGENT" if alert.urgency == "urgent" else "ℹ REFILL"
            reminders.append(
                f"{tag}: {alert.medication_name} — {alert.remaining_doses} dose(s) left "
                f"(estimated runout: {runout_str})"
            )
        return reminders

    @staticmethod
    def _format_interaction_warnings(ctx: AnalysisContext) -> list[str]:
        warnings = []
        for flag in ctx.interaction_flags:
            prefix = "🔴 SEVERE" if flag.severity == "severe" else "🟡 MODERATE" if flag.severity == "moderate" else "🔵 MILD"
            warnings.append(f"{prefix} — {flag.drug_a} + {flag.drug_b}: {flag.description}")
        return warnings

    @staticmethod
    def _build_adherence_metadata(ctx: AnalysisContext) -> dict[str, Any]:
        """Build a summary dict suitable for dashboard widgets."""
        all_scores = [m.score for m in ctx.adherence_metrics.values()]
        overall    = round(sum(all_scores) / len(all_scores), 1) if all_scores else 0.0
        best_streak = max((m.streak_days for m in ctx.adherence_metrics.values()), default=0)
        missed_30d  = sum(m.missed_doses for m in ctx.adherence_metrics.values())

        return {
            "score":   overall,
            "streak":  best_streak,
            "missed":  missed_30d,
            "tier":    MedicationManager._score_to_tier(overall).value,
            "medications": {
                name: {
                    "score":   m.score,
                    "tier":    m.tier.value,
                    "streak":  m.streak_days,
                    "missed":  m.missed_doses,
                }
                for name, m in ctx.adherence_metrics.items()
            },
        }