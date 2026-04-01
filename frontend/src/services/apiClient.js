/**
 * ClinicAI — Unified Frontend API Client
 * =======================================
 * All HTTP calls from the frontend go through this module.
 * Provides typed, documented methods for every backend endpoint.
 *
 * Architecture:
 *   Frontend → [apiClient] → Backend (Flask :5000) → AI Agents (FastAPI :8001-8011)
 *
 * Usage:
 *   import apiClient from '@/services/apiClient';
 *   const result = await apiClient.triage.submit({ symptoms, severity, duration });
 */

const BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

// ── HTTP Helpers ────────────────────────────────────────────────────────────────

function getAuthHeaders() {
  const token = localStorage.getItem('authToken');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function request(method, path, body = null, params = null) {
  let url = `${BASE_URL}${path}`;

  if (params) {
    const qs = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
    );
    if (qs.toString()) url += `?${qs}`;
  }

  const options = {
    method,
    headers: getAuthHeaders(),
    ...(body ? { body: JSON.stringify(body) } : {}),
  };

  try {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      console.warn(`[API] ${method} ${path} → ${res.status}:`, data);
    }
    return data;
  } catch (err) {
    console.error(`[API] ${method} ${path} failed:`, err.message);
    return { error: true, detail: err.message };
  }
}

const get  = (path, params)   => request('GET',    path, null, params);
const post = (path, body)     => request('POST',   path, body);
const put  = (path, body)     => request('PUT',    path, body);
const del  = (path)           => request('DELETE', path);

// ════════════════════════════════════════════════════════════════════════════════
//  API Client — All endpoint namespaces
// ════════════════════════════════════════════════════════════════════════════════

const apiClient = {

  // ── System ──────────────────────────────────────────────────────────────────

  system: {
    /** Check backend health */
    health: ()                    => get('/api/health'),
    /** List all registered routes (for debugging) */
    routes: ()                    => get('/api/routes'),
    /** Get health status of all AI agents */
    agentsStatus: ()              => get('/api/agents/health'),
    /** Check a single agent by name */
    agentHealth: (name)           => get(`/api/agents/health/${name}`),
  },

  // ── Auth ────────────────────────────────────────────────────────────────────

  auth: {
    login:    (creds)             => post('/api/auth/login',    creds),
    register: (userData)          => post('/api/auth/register', userData),
    logout:   ()                  => post('/api/auth/logout',   {}),
    refresh:  ()                  => post('/api/auth/refresh',  {}),
    profile:  ()                  => get('/api/auth/me'),
  },

  // ── Patient Portal ──────────────────────────────────────────────────────────

  portal: {
    /** Patient dashboard — health score, vitals, meds, appointments (requires auth) */
    dashboard:     ()             => get('/api/portal/dashboard'),
    /** Extended dashboard for a specific patient */
    dashboardFull: (patientId)    => get(`/api/portal/dashboard/advanced/${patientId}`),
    /** Check symptoms via Agent 01 (lightweight, no DB) */
    checkSymptoms: (data)         => post('/api/portal/symptoms/check', data),
    /** Chat with AI Health Assistant (Agent 08) */
    chat:          (data)         => post('/api/portal/chat', data),
    /** Chat history for patient */
    chatHistory:   (patientId)    => get(`/api/portal/chat/history/${patientId}`),
    /** Patient's health record summary */
    healthRecord:  ()             => get('/api/portal/health-record'),
    /** Patient's medication list */
    medications:   ()             => get('/api/portal/medications'),
    /** Patient's upcoming appointments */
    appointments:  ()             => get('/api/portal/appointments'),
    /** Patient notifications */
    notifications: ()             => get('/api/portal/notifications'),
  },

  // ── Triage (Agent 01) ───────────────────────────────────────────────────────

  triage: {
    /**
     * Submit symptoms for full triage pipeline (writes to DB + triggers orchestrator).
     * Payload: { patient_id, symptoms, severity, duration, age, sex, conditions, medications }
     */
    submit: (data)                => post('/api/triage/submit', data),
    /** Shorter triage-only form (no orchestrator) */
    analyze: (data)               => post('/api/triage/analyze', data),
    /** Get triage history for a patient */
    history: (patientId)          => get(`/api/triage/history/${patientId}`),
    /** Get full status record by triage ID */
    getById: (triageId)           => get(`/api/agents/triage/${triageId}`),
    /** Get latest triage status for patient from agent cache */
    statusByPatient: (patientId)  => get(`/api/agents/triage/status/${patientId}`),
  },

  // ── Patients ────────────────────────────────────────────────────────────────

  patients: {
    list:         ()              => get('/api/patients/'),
    getById:      (id)            => get(`/api/patients/${id}`),
    /** Patient dashboard (auth required) */
    dashboard:    ()              => get('/api/patients/dashboard'),
    /** Medication list (auth required) */
    medications:  ()              => get('/api/patients/medications'),
    /** Appointment list (auth required) */
    appointments: ()              => get('/api/patients/appointments'),
  },

  // ── Clinical (Doctor-facing) ────────────────────────────────────────────────

  clinical: {
    /** List all doctors with availability */
    doctors:           ()                   => get('/api/clinical/doctors'),
    /** Get a single doctor */
    doctor:            (id)                 => get(`/api/clinical/doctors/${id}`),
    /** Update doctor status */
    setDoctorStatus:   (id, data)           => put(`/api/clinical/doctors/${id}/duty`, data),
    /** Full EHR from Agent 06 */
    ehr:               (patientId)          => get(`/api/clinical/ehr/${patientId}`),
    /** AI clinical summary */
    ehrSummary:        (patientId)          => get(`/api/clinical/ehr/${patientId}/summary`),
    /** Add a clinical note */
    addNote:           (patientId, data)    => post(`/api/clinical/ehr/${patientId}/note`, data),
    /** Latest vitals (Agent 03) */
    vitals:            (patientId)          => get(`/api/clinical/vitals/${patientId}`),
    /** Ingest new vitals */
    ingestVitals:      (patientId, data)    => post(`/api/clinical/vitals/${patientId}/ingest`, data),
    /** Risk assessment (Agent 04) */
    risk:              (patientId)          => get(`/api/clinical/risk/${patientId}`),
    /** Decision support result (Agent 05) */
    decision:          (patientId)          => get(`/api/clinical/decision/${patientId}`),
    /** Request a fresh decision */
    requestDecision:   (data)               => post('/api/clinical/decision/request', data),
    /** All active alerts */
    alerts:            (severity)           => get('/api/clinical/alerts', { severity }),
    /** Acknowledge an alert */
    ackAlert:          (alertId, data)      => post(`/api/clinical/alerts/${alertId}/ack`, data),
    /** Resolve an alert */
    resolveAlert:      (alertId, data)      => post(`/api/clinical/alerts/${alertId}/resolve`, data),
    /** Latest triage records for patient */
    triage:            (patientId)          => get(`/api/clinical/triage/${patientId}`),
    /** Parallel clinical overview (EHR + vitals + risk + triage) */
    overview:          (patientId)          => get(`/api/clinical/overview/${patientId}`),
  },

  // ── Appointments (Agent 02) ─────────────────────────────────────────────────

  appointments: {
    /** Available slots for a doctor on a date */
    slots:   (date, doctorId)     => get('/api/appointments/slots', { date, doctor: doctorId }),
    /** Book an appointment */
    book:    (data)               => post('/api/appointments/book', data),
    /** Get booked times for doctor on date */
    booked:  (date, doctorId)     => get('/api/appointments/booked', { date, doctor: doctorId }),
  },

  // ── Monitoring (Agent 03) ───────────────────────────────────────────────────

  monitoring: {
    /** Ingest a vitals reading */
    ingest:       (patientId, data) => post(`/api/monitoring/ingest/${patientId}`, data),
    /** Latest vitals for patient */
    latest:       (patientId)       => get(`/api/monitoring/vitals/${patientId}`),
    /** Vital signs history */
    history:      (patientId, limit)=> get(`/api/monitoring/vitals/${patientId}/history`, { limit }),
    /** All active monitoring alerts */
    allAlerts:    ()                => get('/api/monitoring/alerts'),
    /** Alert for specific patient */
    patientAlert: (patientId)       => get(`/api/monitoring/alerts/${patientId}`),
    /** Monitoring agent status */
    status:       ()                => get('/api/monitoring/status'),
  },

  // ── Medications (Agent 07) ──────────────────────────────────────────────────

  medications: {
    /** List medications for patient */
    list:          (patientId)    => get(`/api/medications/${patientId}`),
    /** Prescribe a medication */
    prescribe:     (data)         => post('/api/medications/prescribe', data),
    /** Full analysis from Agent 07 */
    analysis:      (patientId)    => get(`/api/agents/medications/${patientId}/analysis`),
    /** Check drug-drug interactions */
    interactions:  (drugs)        => post('/api/agents/medications/interactions', { medications: drugs }),
  },

  // ── Analytics (Agent 09) ────────────────────────────────────────────────────

  analytics: {
    /** Population health metrics */
    population: ()                => get('/api/analytics/population'),
    /** Doctor performance analytics */
    doctor:     (doctorId)        => get(`/api/analytics/doctor/${doctorId}`),
    /** Generate a custom report */
    report:     (filters)         => post('/api/analytics/report', { filters }),
    /** Full analytics dashboard (population + agents status) */
    dashboard:  ()                => get('/api/analytics/dashboard'),
    /** Security & compliance report */
    compliance: ()                => get('/api/analytics/compliance'),
  },

  // ── Emergency (Agent 10) ────────────────────────────────────────────────────

  emergency: {
    /** All active emergency alerts */
    alerts:      (severity)       => get('/api/agents/emergency/alerts', { severity }),
    /** Trigger an emergency event */
    trigger:     (data)           => post('/api/agents/emergency/trigger', data),
    /** Acknowledge an alert */
    acknowledge: (alertId, data)  => post(`/api/agents/emergency/acknowledge/${alertId}`, data),
    /** Resolve an alert */
    resolve:     (alertId, data)  => post(`/api/agents/emergency/resolve/${alertId}`, data),
  },

  // ── Direct Agent Proxy (/api/agents/*) ─────────────────────────────────────

  agents: {
    /** Direct triage call to Agent 01 (no DB, instant) */
    triage:       (data)          => post('/api/agents/triage', data),
    /** Risk scoring with full profile (Agent 04) */
    scoreRisk:    (data)          => post('/api/agents/risk/score', data),
    /** Risk history */
    riskHistory:  (patientId, n)  => get(`/api/agents/risk/${patientId}/history`, { limit: n }),
    /** Request clinical decision from Agent 05 */
    decision:     (data)          => post('/api/agents/decision/request', data),
    /** EHR context (Agent 06) */
    ehrContext:   (patientId)     => get(`/api/agents/ehr/${patientId}/context`),
    /** Assistant chat (Agent 08) */
    chat:         (data)          => post('/api/agents/chat', data),
    /** Population analytics (Agent 09) */
    analytics:    ()              => get('/api/agents/analytics/population'),
    /** Compliance report (Agent 11) */
    compliance:   ()              => get('/api/agents/security/compliance'),
    /** Audit logs */
    audit:        (from, to)      => get('/api/agents/security/audit', { from, to }),
  },

  // ── Admin ───────────────────────────────────────────────────────────────────

  admin: {
    stats:     ()                 => get('/api/admin/stats'),
    users:     ()                 => get('/api/admin/users'),
  },
};

export default apiClient;

// ── Named exports for convenience ───────────────────────────────────────────────
export const {
  system,
  auth,
  portal,
  triage,
  patients,
  clinical,
  appointments,
  monitoring,
  medications,
  analytics,
  emergency,
  agents,
  admin,
} = apiClient;
