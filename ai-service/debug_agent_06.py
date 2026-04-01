import sys
import os

# Add the root directory to sys.path
sys.path.append(os.getcwd())

try:
    import agents.agent_06_ehr.main
    print("Agent imported successfully")
except Exception as e:
    import traceback
    traceback.print_exc()
