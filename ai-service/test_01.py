import subprocess
import traceback

with open("test_01.log", "w") as f:
    try:
        process = subprocess.Popen(
            ["python", "-m", "agents.agent_01_triage.main"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True
        )
        for i in range(20):
            line = process.stdout.readline()
            if not line:
                break
            f.write(line)
            f.flush()
        process.kill()
    except Exception as e:
        f.write(traceback.format_exc())
