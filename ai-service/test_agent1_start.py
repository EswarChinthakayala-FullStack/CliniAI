import sys
import os

sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from agents.agent_01_triage.main import app
import uvicorn

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001, log_level="debug")
