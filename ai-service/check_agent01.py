import sys
import traceback
try:
    import agents.agent_01_triage.main
    with open("check_agent01_out.txt", "w") as f:
        f.write("Success")
except Exception as e:
    with open("check_agent01_out.txt", "w") as f:
        f.write(traceback.format_exc())
