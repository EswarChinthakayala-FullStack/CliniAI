"""
Agent-11: Security Compliance Guardian — Access Control & Audit Intelligence Engine

Responsibilities:
  - Role-Based Access Control (RBAC) with attribute-based enrichment (ABAC)
  - Contextual anomaly detection (time-of-day, rate limiting, geo, sensitive resources)
  - Cryptographically-structured immutable audit trail
  - Regulatory policy engine (HIPAA, GDPR, ISO 27001)
  - LLM-powered executive compliance briefing
  - Threat intelligence aggregation & alert escalation
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import sys
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from .models import AccessDecision, AccessRequest, SecurityAuditEntry

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))
from llm_engine import OllamaEngine

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Enums & Constants
# ─────────────────────────────────────────────────────────────────────────────

class DecisionOutcome(str, Enum):
    GRANTED  = "GRANTED"
    DENIED   = "DENIED"
    ESCALATE = "ESCALATE"   # Granted but flagged for human review


class RiskLevel(str, Enum):
    NONE     = "none"
    LOW      = "low"
    MEDIUM   = "medium"
    HIGH     = "high"
    CRITICAL = "critical"


class PolicyFramework(str, Enum):
    HIPAA    = "HIPAA"
    GDPR     = "GDPR"
    ISO27001 = "ISO-27001"


# Rate-limiting thresholds (requests per minute per user)
RATE_LIMIT_RPM: dict[str, int] = {
    "Doctor":        60,
    "Nurse":         40,
    "Admin":         30,
    "Patient":       20,
    "ExternalAgent": 10,
}

# Off-hours access window (24h, UTC) — access outside triggers anomaly
OFF_HOURS_START = 22   # 10 PM
OFF_HOURS_END   =  6   # 6 AM

# Anomaly score thresholds
ANOMALY_ESCALATE_THRESHOLD  = 0.6
ANOMALY_DENY_THRESHOLD      = 0.85

LLM_MAX_TOKENS  = 400
LLM_TEMPERATURE = 0.15   # near-deterministic for compliance output


# ─────────────────────────────────────────────────────────────────────────────
# RBAC + ABAC Policy Tables
# ─────────────────────────────────────────────────────────────────────────────

# Role → permitted actions
ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "Doctor":        frozenset({"READ", "WRITE", "SUMMARY", "PRINT", "EXPORT"}),
    "Nurse":         frozenset({"READ", "WRITE", "SUMMARY"}),
    "Admin":         frozenset({"READ", "ANALYTICS", "AUDIT", "MANAGE_USERS"}),
    "Pharmacist":    frozenset({"READ", "WRITE", "DISPENSE"}),
    "LabTech":       frozenset({"READ", "WRITE", "SUBMIT_RESULTS"}),
    "Patient":       frozenset({"READ"}),
    "ExternalAgent": frozenset({"READ"}),
    "Auditor":       frozenset({"READ", "AUDIT"}),
}

# Resource → roles that may access it
RESOURCE_POLICY: dict[str, frozenset[str]] = {
    "EHR_RECORD":          frozenset({"Doctor", "Nurse", "Patient", "Auditor"}),
    "VITAL_STREAM":        frozenset({"Doctor", "Nurse"}),
    "MEDICATION_RECORD":   frozenset({"Doctor", "Nurse", "Pharmacist"}),
    "LAB_RESULTS":         frozenset({"Doctor", "Nurse", "LabTech"}),
    "ANALYTICS_DASHBOARD": frozenset({"Admin", "Doctor"}),
    "SECURITY_LOGS":       frozenset({"Admin", "Auditor"}),
    "USER_MANAGEMENT":     frozenset({"Admin"}),
    "BILLING_RECORD":      frozenset({"Admin", "Patient"}),
    "CONSENT_RECORD":      frozenset({"Doctor", "Admin", "Patient"}),
}

# Sensitive resources requiring additional ABAC checks
HIGH_SENSITIVITY_RESOURCES = frozenset({
    "SECURITY_LOGS", "USER_MANAGEMENT", "CONSENT_RECORD",
})

# Actions that always trigger anomaly regardless of role
DANGEROUS_ACTIONS = frozenset({"DELETE", "BULK_EXPORT", "OVERRIDE_CONSENT"})

# Regulatory frameworks applicable per resource
RESOURCE_REGULATIONS: dict[str, list[PolicyFramework]] = {
    "EHR_RECORD":        [PolicyFramework.HIPAA, PolicyFramework.GDPR],
    "VITAL_STREAM":      [PolicyFramework.HIPAA],
    "MEDICATION_RECORD": [PolicyFramework.HIPAA, PolicyFramework.GDPR],
    "LAB_RESULTS":       [PolicyFramework.HIPAA, PolicyFramework.GDPR],
    "SECURITY_LOGS":     [PolicyFramework.ISO27001, PolicyFramework.GDPR],
    "BILLING_RECORD":    [PolicyFramework.HIPAA],
    "CONSENT_RECORD":    [PolicyFramework.GDPR, PolicyFramework.HIPAA],
}


# ─────────────────────────────────────────────────────────────────────────────
# Internal Data Structures
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class AnomalySignal:
    signal_id:   str
    signal_type: str            # e.g. "OFF_HOURS", "RATE_EXCEEDED", "DANGEROUS_ACTION"
    description: str
    weight:      float          # 0.0 – 1.0 contribution to total anomaly score
    risk_level:  RiskLevel


@dataclass
class PolicyViolation:
    framework:  PolicyFramework
    rule_id:    str
    description: str
    severity:   str             # "warning" | "violation" | "breach"


@dataclass
class ValidationContext:
    """Full enriched context assembled during a single validate_access call."""
    request:           AccessRequest
    request_id:        str
    timestamp:         datetime
    outcome:           DecisionOutcome         = DecisionOutcome.GRANTED
    deny_reason:       str                     = ""
    anomaly_signals:   list[AnomalySignal]     = field(default_factory=list)
    anomaly_score:     float                   = 0.0
    risk_level:        RiskLevel               = RiskLevel.NONE
    policy_violations: list[PolicyViolation]   = field(default_factory=list)
    compliance_flags:  list[str]               = field(default_factory=list)
    applicable_regs:   list[PolicyFramework]   = field(default_factory=list)
    chain_hash:        str                     = ""   # for audit chain integrity


# ─────────────────────────────────────────────────────────────────────────────
# Agent-11: Security Compliance Guardian
# ─────────────────────────────────────────────────────────────────────────────

class SecurityComplianceManager:
    """
    Agent-11 Security Compliance Guardian.

    Validation pipeline per access request:
        1. RBAC check        — role recognised + action permitted for role
        2. Resource policy   — role authorised for specific resource
        3. ABAC enrichment   — attribute checks (patient owns record, etc.)
        4. Anomaly detection — time, rate, action, sensitivity signals
        5. Policy engine     — HIPAA / GDPR / ISO-27001 rule evaluation
        6. Risk scoring      — weighted anomaly aggregation → risk level
        7. Final decision    — GRANTED / ESCALATE / DENIED
        8. Audit persistence — append-only buffer with chain hash
    """

    def __init__(self) -> None:
        self.llm          = OllamaEngine()
        self._llm_loaded  = False

        # Audit: append-only, indexed by request_id
        self._audit_buffer: list[SecurityAuditEntry]        = []
        self._audit_index:  dict[str, SecurityAuditEntry]   = {}

        # Rate limiting: user_id → list of request timestamps (rolling window)
        self._rate_tracker: dict[str, list[datetime]] = defaultdict(list)

        # Threat intel: user_ids under active watch
        self._watchlist: set[str] = set()

        # Running stats
        self._stats = {
            "total":      0,
            "granted":    0,
            "escalated":  0,
            "denied":     0,
            "anomalies":  0,
            "violations": 0,
        }

    # ── Public: Access Validation ─────────────────────────────────────────────

    def validate_access(self, request: AccessRequest) -> AccessDecision:
        """
        Main entry point. Run the full security validation pipeline and
        return a structured AccessDecision.
        """
        ctx = ValidationContext(
            request    = request,
            request_id = str(uuid.uuid4()),
            timestamp  = datetime.now(timezone.utc),
        )

        logger.info(
            "[Agent-11] Validating access: user=%s role=%s action=%s resource=%s",
            request.user_id, request.role, request.action, request.resource,
        )

        self._check_rbac(ctx)
        if ctx.outcome != DecisionOutcome.DENIED:
            self._check_resource_policy(ctx)
        if ctx.outcome != DecisionOutcome.DENIED:
            self._check_abac(ctx)

        self._detect_anomalies(ctx)
        self._evaluate_policies(ctx)
        self._compute_risk(ctx)
        self._apply_risk_to_decision(ctx)
        self._persist_audit(ctx)
        self._update_stats(ctx)

        if ctx.outcome in (DecisionOutcome.DENIED, DecisionOutcome.ESCALATE):
            logger.warning(
                "[Agent-11] %s — %s | anomaly=%.2f | flags=%s",
                ctx.outcome.value, ctx.deny_reason or "Escalation triggered",
                ctx.anomaly_score, ctx.compliance_flags,
            )

        return AccessDecision(
            request_id         = ctx.request_id,
            decision           = ctx.outcome.value,
            reason             = ctx.deny_reason or "Access authorised by RBAC/ABAC policy.",
            compliance_flags   = ctx.compliance_flags,
            anomaly_score      = round(ctx.anomaly_score, 4),
            risk_level         = ctx.risk_level.value,
            applicable_regs    = [r.value for r in ctx.applicable_regs],
            policy_violations  = [
                {"framework": v.framework.value, "rule": v.rule_id, "desc": v.description, "severity": v.severity}
                for v in ctx.policy_violations
            ],
            timestamp          = ctx.timestamp.isoformat(),
            audit_chain_hash   = ctx.chain_hash,
        )

    # ── Stage 1: RBAC ─────────────────────────────────────────────────────────

    def _check_rbac(self, ctx: ValidationContext) -> None:
        role = ctx.request.role

        if role not in ROLE_PERMISSIONS:
            ctx.outcome     = DecisionOutcome.DENIED
            ctx.deny_reason = f"Unrecognised role '{role}'."
            ctx.compliance_flags.append(f"UNKNOWN_ROLE:{role}")
            return

        if ctx.request.action not in ROLE_PERMISSIONS[role]:
            ctx.outcome     = DecisionOutcome.DENIED
            ctx.deny_reason = (
                f"Role '{role}' does not hold permission for action '{ctx.request.action}'."
            )
            ctx.compliance_flags.append(
                f"ACTION_FORBIDDEN:{ctx.request.action}@{role}"
            )

    # ── Stage 2: Resource Policy ──────────────────────────────────────────────

    def _check_resource_policy(self, ctx: ValidationContext) -> None:
        resource = ctx.request.resource
        if resource not in RESOURCE_POLICY:
            # Unknown resource — log and allow with flag
            ctx.compliance_flags.append(f"UNKNOWN_RESOURCE:{resource}")
            return

        if ctx.request.role not in RESOURCE_POLICY[resource]:
            ctx.outcome     = DecisionOutcome.DENIED
            ctx.deny_reason = (
                f"Role '{ctx.request.role}' is not authorised to access resource '{resource}'."
            )
            ctx.compliance_flags.append(
                f"RESOURCE_ACCESS_DENIED:{resource}@{ctx.request.role}"
            )

    # ── Stage 3: ABAC Enrichment ──────────────────────────────────────────────

    def _check_abac(self, ctx: ValidationContext) -> None:
        req = ctx.request

        # Patients may only read their own records
        if req.role == "Patient":
            owner = getattr(req, "record_owner_id", None)
            if owner and owner != req.user_id:
                ctx.outcome     = DecisionOutcome.DENIED
                ctx.deny_reason = "Patient may only access their own clinical records."
                ctx.compliance_flags.append("PATIENT_CROSS_ACCESS:ABAC_VIOLATION")
                return

        # Watchlisted users require escalation regardless of valid permissions
        if req.user_id in self._watchlist:
            ctx.outcome     = DecisionOutcome.ESCALATE
            ctx.compliance_flags.append(f"WATCHLIST_USER:{req.user_id}")

        # High-sensitivity resource — require MFA claim if present
        if req.resource in HIGH_SENSITIVITY_RESOURCES:
            mfa_verified = getattr(req, "mfa_verified", False)
            if not mfa_verified:
                ctx.compliance_flags.append(f"MFA_NOT_VERIFIED:{req.resource}")
                ctx.anomaly_signals.append(AnomalySignal(
                    signal_id   = str(uuid.uuid4()),
                    signal_type = "MFA_MISSING",
                    description = f"MFA not confirmed for high-sensitivity resource '{req.resource}'.",
                    weight      = 0.35,
                    risk_level  = RiskLevel.HIGH,
                ))

    # ── Stage 4: Anomaly Detection ────────────────────────────────────────────

    def _detect_anomalies(self, ctx: ValidationContext) -> None:
        req   = ctx.request
        now   = ctx.timestamp
        sigs  = ctx.anomaly_signals

        # 4a. Dangerous action
        if req.action in DANGEROUS_ACTIONS:
            sigs.append(AnomalySignal(
                signal_id   = str(uuid.uuid4()),
                signal_type = "DANGEROUS_ACTION",
                description = f"High-risk action '{req.action}' attempted by {req.role}.",
                weight      = 0.85,
                risk_level  = RiskLevel.CRITICAL,
            ))
            ctx.compliance_flags.append(f"DANGEROUS_ACTION:{req.action}")

        # 4b. Off-hours access
        hour = now.hour
        if hour >= OFF_HOURS_START or hour < OFF_HOURS_END:
            sigs.append(AnomalySignal(
                signal_id   = str(uuid.uuid4()),
                signal_type = "OFF_HOURS_ACCESS",
                description = f"Access at {hour:02d}:00 UTC falls outside standard operating hours.",
                weight      = 0.25,
                risk_level  = RiskLevel.MEDIUM,
            ))
            ctx.compliance_flags.append(f"OFF_HOURS:{hour:02d}h_UTC")

        # 4c. Rate limiting
        uid = req.user_id
        limit = RATE_LIMIT_RPM.get(req.role, 20)
        self._rate_tracker[uid].append(now)
        # Prune entries older than 60 seconds
        self._rate_tracker[uid] = [
            t for t in self._rate_tracker[uid]
            if (now - t).total_seconds() <= 60
        ]
        if len(self._rate_tracker[uid]) > limit:
            sigs.append(AnomalySignal(
                signal_id   = str(uuid.uuid4()),
                signal_type = "RATE_LIMIT_EXCEEDED",
                description = (
                    f"User {uid} made {len(self._rate_tracker[uid])} requests/min "
                    f"(limit: {limit})."
                ),
                weight      = 0.55,
                risk_level  = RiskLevel.HIGH,
            ))
            ctx.compliance_flags.append(f"RATE_EXCEEDED:{uid}")

        # 4d. Bulk export flag
        if req.action == "BULK_EXPORT":
            sigs.append(AnomalySignal(
                signal_id   = str(uuid.uuid4()),
                signal_type = "DATA_EXFILTRATION_RISK",
                description = "Bulk export request detected — potential data exfiltration.",
                weight      = 0.75,
                risk_level  = RiskLevel.CRITICAL,
            ))

        # 4e. Successive denials — indicate brute-force or misconfiguration
        recent_denials = sum(
            1 for e in self._audit_buffer[-20:]
            if e.request.user_id == uid and e.decision.decision == "DENIED"
        )
        if recent_denials >= 3:
            sigs.append(AnomalySignal(
                signal_id   = str(uuid.uuid4()),
                signal_type = "REPEATED_DENIALS",
                description = f"User {uid} has {recent_denials} recent denials — possible brute-force.",
                weight      = 0.60,
                risk_level  = RiskLevel.HIGH,
            ))
            ctx.compliance_flags.append(f"REPEATED_DENIALS:{uid}")
            self._watchlist.add(uid)   # auto-watchlist

    # ── Stage 5: Policy Engine ────────────────────────────────────────────────

    def _evaluate_policies(self, ctx: ValidationContext) -> None:
        req  = ctx.request
        regs = RESOURCE_REGULATIONS.get(req.resource, [])
        ctx.applicable_regs.extend(regs)

        for framework in regs:
            if framework == PolicyFramework.HIPAA:
                self._evaluate_hipaa(ctx)
            elif framework == PolicyFramework.GDPR:
                self._evaluate_gdpr(ctx)
            elif framework == PolicyFramework.ISO27001:
                self._evaluate_iso27001(ctx)

    def _evaluate_hipaa(self, ctx: ValidationContext) -> None:
        req = ctx.request

        # Minimum Necessary Standard
        if req.action in {"BULK_EXPORT", "SUMMARY"} and req.role == "Patient":
            ctx.policy_violations.append(PolicyViolation(
                framework   = PolicyFramework.HIPAA,
                rule_id     = "164.514(b)",
                description = "Minimum Necessary Standard: patient requesting bulk/summary export.",
                severity    = "violation",
            ))

        # Audit control requirement
        if req.resource == "EHR_RECORD" and not getattr(req, "audit_logged", True):
            ctx.policy_violations.append(PolicyViolation(
                framework   = PolicyFramework.HIPAA,
                rule_id     = "164.312(b)",
                description = "Audit control: EHR access not logged by calling system.",
                severity    = "warning",
            ))

    def _evaluate_gdpr(self, ctx: ValidationContext) -> None:
        req = ctx.request

        # Data minimisation
        if req.action == "BULK_EXPORT":
            ctx.policy_violations.append(PolicyViolation(
                framework   = PolicyFramework.GDPR,
                rule_id     = "Art.5(1)(c)",
                description = "Data minimisation principle: bulk export may exceed purpose limitation.",
                severity    = "violation",
            ))

        # Right of access — patients must be able to READ their own data
        if req.role == "Patient" and req.action == "READ":
            # This is compliant — no violation, just record the entitlement
            ctx.compliance_flags.append("GDPR_SUBJECT_ACCESS_RIGHT:COMPLIANT")

    def _evaluate_iso27001(self, ctx: ValidationContext) -> None:
        # A.9.4.1 — Information access restriction
        if any(s.signal_type == "OFF_HOURS_ACCESS" for s in ctx.anomaly_signals):
            ctx.policy_violations.append(PolicyViolation(
                framework   = PolicyFramework.ISO27001,
                rule_id     = "A.9.4.1",
                description = "Information access restriction: off-hours access to security logs.",
                severity    = "warning",
            ))

    # ── Stage 6: Risk Scoring ─────────────────────────────────────────────────

    def _compute_risk(self, ctx: ValidationContext) -> None:
        if not ctx.anomaly_signals:
            ctx.anomaly_score = 0.0
            ctx.risk_level    = RiskLevel.NONE
            return

        # Weighted sum, capped at 1.0
        raw_score = min(sum(s.weight for s in ctx.anomaly_signals), 1.0)
        ctx.anomaly_score = round(raw_score, 4)

        if raw_score >= 0.85:
            ctx.risk_level = RiskLevel.CRITICAL
        elif raw_score >= 0.65:
            ctx.risk_level = RiskLevel.HIGH
        elif raw_score >= 0.40:
            ctx.risk_level = RiskLevel.MEDIUM
        elif raw_score > 0.0:
            ctx.risk_level = RiskLevel.LOW
        else:
            ctx.risk_level = RiskLevel.NONE

    # ── Stage 7: Final Decision ───────────────────────────────────────────────

    def _apply_risk_to_decision(self, ctx: ValidationContext) -> None:
        if ctx.outcome == DecisionOutcome.DENIED:
            return  # Already denied — no override

        if ctx.anomaly_score >= ANOMALY_DENY_THRESHOLD:
            ctx.outcome     = DecisionOutcome.DENIED
            ctx.deny_reason = (
                f"Access denied by anomaly engine (score={ctx.anomaly_score:.2f}, "
                f"risk={ctx.risk_level.value}). "
                f"Signals: {[s.signal_type for s in ctx.anomaly_signals]}"
            )
        elif ctx.anomaly_score >= ANOMALY_ESCALATE_THRESHOLD:
            ctx.outcome = DecisionOutcome.ESCALATE
            ctx.compliance_flags.append(
                f"ESCALATED_FOR_REVIEW:score={ctx.anomaly_score:.2f}"
            )

    # ── Stage 8: Audit Persistence ────────────────────────────────────────────

    def _persist_audit(self, ctx: ValidationContext) -> None:
        # Compute chain hash: SHA-256 of (prev_hash + request_id + decision + timestamp)
        prev_hash     = self._audit_buffer[-1].chain_hash if self._audit_buffer else "GENESIS"
        chain_payload = f"{prev_hash}:{ctx.request_id}:{ctx.outcome.value}:{ctx.timestamp.isoformat()}"
        ctx.chain_hash = hashlib.sha256(chain_payload.encode()).hexdigest()

        decision_obj = AccessDecision(
            request_id        = ctx.request_id,
            decision          = ctx.outcome.value,
            reason            = ctx.deny_reason or "Authorised.",
            compliance_flags  = ctx.compliance_flags,
            anomaly_score     = ctx.anomaly_score,
            risk_level        = ctx.risk_level.value,
            applicable_regs   = [r.value for r in ctx.applicable_regs],
            policy_violations = [],
            timestamp         = ctx.timestamp.isoformat(),
            audit_chain_hash  = ctx.chain_hash,
        )

        entry = SecurityAuditEntry(
            audit_id   = str(uuid.uuid4()),
            request    = ctx.request,
            decision   = decision_obj,
            chain_hash = ctx.chain_hash,
        )
        self._audit_buffer.append(entry)
        self._audit_index[ctx.request_id] = entry

    # ── Stats Tracking ────────────────────────────────────────────────────────

    def _update_stats(self, ctx: ValidationContext) -> None:
        self._stats["total"] += 1
        if ctx.outcome == DecisionOutcome.GRANTED:
            self._stats["granted"] += 1
        elif ctx.outcome == DecisionOutcome.ESCALATE:
            self._stats["escalated"] += 1
        else:
            self._stats["denied"] += 1
        if ctx.anomaly_score > 0:
            self._stats["anomalies"] += 1
        if ctx.policy_violations:
            self._stats["violations"] += len(ctx.policy_violations)

    # ── Public: Watchlist Management ─────────────────────────────────────────

    def add_to_watchlist(self, user_id: str, reason: str = "") -> None:
        self._watchlist.add(user_id)
        logger.warning("[Agent-11] User %s added to watchlist. Reason: %s", user_id, reason)

    def remove_from_watchlist(self, user_id: str) -> bool:
        if user_id in self._watchlist:
            self._watchlist.discard(user_id)
            return True
        return False

    # ── Public: Audit Retrieval ───────────────────────────────────────────────

    def get_audit_trail(
        self,
        user_id: str | None     = None,
        resource: str | None    = None,
        decision: str | None    = None,
        limit: int              = 100,
    ) -> list[SecurityAuditEntry]:
        """Filter audit buffer by optional criteria."""
        results = self._audit_buffer
        if user_id:
            results = [e for e in results if e.request.user_id == user_id]
        if resource:
            results = [e for e in results if e.request.resource == resource]
        if decision:
            results = [e for e in results if e.decision.decision == decision]
        return results[-limit:]

    def verify_audit_chain_integrity(self) -> tuple[bool, str]:
        """
        Re-compute the audit chain hash from scratch and compare.
        Returns (is_intact, message).
        """
        if not self._audit_buffer:
            return True, "Audit buffer is empty."

        prev = "GENESIS"
        for entry in self._audit_buffer:
            expected = hashlib.sha256(
                f"{prev}:{entry.request_id}:{entry.decision.decision}:{entry.decision.timestamp}".encode()
            ).hexdigest()
            if expected != entry.chain_hash:
                return False, f"Chain integrity violation at audit_id={entry.audit_id}"
            prev = entry.chain_hash

        return True, f"Audit chain intact. {len(self._audit_buffer)} entries verified."

    def get_threat_summary(self) -> dict[str, Any]:
        """Return a quick threat intelligence snapshot."""
        high_risk = [
            e for e in self._audit_buffer
            if e.decision.anomaly_score >= ANOMALY_ESCALATE_THRESHOLD
        ]
        top_offenders = defaultdict(int)
        for e in self._audit_buffer:
            if e.decision.decision == "DENIED":
                top_offenders[e.request.user_id] += 1

        return {
            "total_requests":       self._stats["total"],
            "granted":              self._stats["granted"],
            "escalated":            self._stats["escalated"],
            "denied":               self._stats["denied"],
            "anomaly_events":       self._stats["anomalies"],
            "policy_violations":    self._stats["violations"],
            "watchlist_size":       len(self._watchlist),
            "high_risk_events":     len(high_risk),
            "top_denied_users":     dict(sorted(top_offenders.items(), key=lambda x: -x[1])[:5]),
        }

    # ── Public: LLM Compliance Briefing ──────────────────────────────────────

    def generate_compliance_briefing(
        self,
        period_label: str = "Last 24 Hours",
    ) -> str:
        """
        Invoke LLM to produce a HIPAA/GDPR executive compliance briefing
        from aggregated audit statistics. Falls back to rule-based summary.
        """
        if not self._audit_buffer:
            return "No access logs recorded in this period. Audit buffer empty."

        threat  = self.get_threat_summary()
        intact, chain_msg = self.verify_audit_chain_integrity()

        # Top violations by framework
        violation_counts: dict[str, int] = defaultdict(int)
        for entry in self._audit_buffer:
            for v in getattr(entry.decision, "policy_violations", []):
                violation_counts[v.get("framework", "UNKNOWN")] += 1

        violations_summary = (
            ", ".join(f"{k}: {v}" for k, v in violation_counts.items())
            or "None recorded."
        )

        system_prompt = (
            "You are Agent-11, a healthcare data security compliance AI "
            "embedded in a hospital SIEM platform. "
            "Produce a concise, professional executive briefing for a CISO / HIPAA Privacy Officer. "
            "Structure as: (1) Period Summary (2 sentences), "
            "(2) Risk Highlights (bullet points, 3–5 items), "
            "(3) Regulatory Compliance Status (HIPAA/GDPR/ISO), "
            "(4) Recommended Actions (numbered, 2–4 items). "
            "Use formal language. Keep total under 250 words."
        )

        user_prompt = (
            f"Reporting period: {period_label}\n"
            f"Total access requests: {threat['total_requests']}\n"
            f"Granted: {threat['granted']} | Escalated: {threat['escalated']} | Denied: {threat['denied']}\n"
            f"High-risk anomaly events: {threat['high_risk_events']}\n"
            f"Policy violations by framework: {violations_summary}\n"
            f"Active watchlist users: {threat['watchlist_size']}\n"
            f"Audit chain integrity: {'INTACT' if intact else 'COMPROMISED — ' + chain_msg}\n"
            f"Top denied users: {threat['top_denied_users']}"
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
                max_new_tokens     = LLM_MAX_TOKENS,
                do_sample          = False,
                temperature        = LLM_TEMPERATURE,
                repetition_penalty = 1.1,
                pad_token_id       = self.llm.pipe.tokenizer.eos_token_id,
            )
            raw = outputs[0]["generated_text"]
            return raw.split("<|assistant|>")[-1].strip()

        except Exception as exc:  # noqa: BLE001
            logger.error("[Agent-11] LLM briefing generation failed: %s", exc, exc_info=True)
            return self._fallback_briefing(threat, intact, chain_msg, violations_summary, period_label)

    def _ensure_llm_loaded(self) -> None:
        if not self._llm_loaded:
            self.llm.load()
            self._llm_loaded = True

    @staticmethod
    def _fallback_briefing(
        threat:             dict[str, Any],
        intact:             bool,
        chain_msg:          str,
        violations_summary: str,
        period_label:       str,
    ) -> str:
        lines = [
            f"SECURITY COMPLIANCE BRIEFING — {period_label}",
            "=" * 55,
            "",
            "1. PERIOD SUMMARY",
            f"   {threat['total_requests']} access requests processed. "
            f"{threat['denied']} denied, {threat['escalated']} escalated for review.",
            "",
            "2. RISK HIGHLIGHTS",
            f"   • High-risk anomaly events:    {threat['high_risk_events']}",
            f"   • Active watchlist users:      {threat['watchlist_size']}",
            f"   • Policy violations detected:  {threat['policy_violations']}",
            f"   • Audit chain integrity:       {'INTACT' if intact else 'COMPROMISED'}",
        ]
        if threat["top_denied_users"]:
            lines.append(f"   • Top denied user IDs:         {list(threat['top_denied_users'].keys())[:3]}")
        lines += [
            "",
            "3. REGULATORY COMPLIANCE STATUS",
            f"   Framework violations: {violations_summary}",
            "",
            "4. RECOMMENDED ACTIONS",
            "   1. Review all escalated access events with your security team.",
            "   2. Investigate repeated-denial users for potential brute-force activity.",
            "   3. Confirm MFA enforcement for high-sensitivity resource access.",
        ]
        if not intact:
            lines.append("   4. URGENT: Audit chain integrity violation detected — initiate forensic review.")
        return "\n".join(lines)