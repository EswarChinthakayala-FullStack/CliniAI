import sys
import os
import io
import contextlib

sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from agents.agent_01_triage.main import app
import uvicorn

def run_it():
    import traceback
    try:
        # Just run it for 5 seconds and exit
        import threading
        import time
        
        def killer():
            time.sleep(10)
            os._exit(0)
            
        threading.Thread(target=killer, daemon=True).start()
        
        uvicorn.run(app, host="0.0.0.0", port=8001)
    except Exception as e:
        print("EXCEPTION:", traceback.format_exc())

if __name__ == "__main__":
    with open("agent1_debug.txt", "w") as f:
        with contextlib.redirect_stdout(f), contextlib.redirect_stderr(f):
            run_it()
