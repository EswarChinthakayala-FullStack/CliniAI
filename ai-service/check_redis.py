import redis
import os
from dotenv import load_dotenv

load_dotenv()
REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", 6379))

r = redis.Redis(host=REDIS_HOST, port=REDIS_PORT, decode_responses=True)

try:
    streams = r.keys("*")
    print(f"Keys in Redis: {streams}")
    for stream in ["triage_result", "ehr_updated", "risk_score_updated", "medication_ready", "decision_ready", "appointment_ready"]:
        try:
            info = r.xinfo_groups(stream)
            print(f"Groups for {stream}: {info}")
            # Get last message id
            last = r.xrevrange(stream, count=1)
            print(f"Last message in {stream}: {last}")
        except redis.exceptions.ResponseError:
            print(f"Stream {stream} does not exist or has no groups.")
except Exception as e:
    print(f"Error checking Redis: {e}")
