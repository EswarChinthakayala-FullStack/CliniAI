import requests
import time

def check_all():
    print("📋 Checking Clinical Agent Cluster Status...")
    for i in range(14):
        port = 8000 + i
        url = f"http://localhost:{port}/health"
        if i == 13: url = "http://localhost:8013/health"
        
        try:
            r = requests.get(url, timeout=2)
            if r.status_code == 200:
                print(f"✅ Agent {i:02d}: ONLINE ({r.json().get('status', 'OK')})", flush=True)
            else:
                print(f"⚠️ Agent {i:02d}: ERROR {r.status_code}", flush=True)
        except Exception as e:
            print(f"❌ Agent {i:02d}: OFFLINE (Port {port}) - {str(e)}", flush=True)

if __name__ == "__main__":
    check_all()
