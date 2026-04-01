"""
🧹 Flush stale Redis Streams data before a clean restart.
Run this BEFORE starting agents to prevent old events from replaying.
"""
import redis

r = redis.Redis(host='localhost', port=6379, decode_responses=True)

# All streams used by the pipeline
STREAMS = [
    'triage_request', 'triage_result', 'ehr_updated',
    'risk_score_updated', 'medication_ready', 'decision_ready',
    'appointment_scheduled', 'orchestrator_update',
    'vital_alert', 'emergency_alert', 'clinical_synthesis',
]

# Delete all dedup lock keys
deleted = 0
for key in r.scan_iter("processed:*"):
    r.delete(key)
    deleted += 1
print(f"🗑️  Deleted {deleted} dedup lock keys")

# Trim all streams to 0 entries
for stream in STREAMS:
    try:
        r.xtrim(stream, maxlen=0)
        # Delete all consumer groups to force fresh starts
        groups = r.xinfo_groups(stream)
        for g in groups:
            try:
                r.xgroup_destroy(stream, g['name'])
            except Exception:
                pass
        print(f"✅ Flushed stream: {stream}")
    except Exception:
        print(f"⏭️  Stream {stream} does not exist yet (OK)")

print("\n🎉 Redis is clean. You can now start agents safely.")
