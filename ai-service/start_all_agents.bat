@echo off
setlocal enabledelayedexpansion

echo Starting ClinicAI Ecosystem with Centralized LLM...
set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"

set PYTHONPATH=.;%PYTHONPATH%
set PYTHONIOENCODING=utf-8

:: Use venv python if it exists
set PYTHON_EXEC=python
if exist venv\Scripts\python.exe (
    set PYTHON_EXEC=venv\Scripts\python.exe
)

:: Create a logs directory if it doesn't exist
if not exist logs mkdir logs

:: 1. START THE CENTRAL LLM SERVICE FIRST
echo Starting Centralized LLM Service (Agent 13) on port 8013...
echo Please wait, model loading will take ~10-15 seconds (using Ollama)...
set IS_LLM_SERVER=true
start /B %PYTHON_EXEC% -m agents.agent_13_llm.main > logs\agent_13_llm.log 2>&1

:: Give the LLM service some time to initialize
ping 127.0.0.1 -n 11 >nul
set IS_LLM_SERVER=false
set CLINICAI_LLM_URL=http://127.0.0.1:8013

:: 2. START THE REST OF THE AGENTS
set AGENTS=agent_00_orchestrator agent_01_triage agent_02_appointment agent_03_monitoring agent_04_risk agent_05_decision_support agent_06_ehr agent_07_medication agent_08_assistant agent_09_analytics agent_10_emergency agent_11_security agent_12_portal

for %%A in (%AGENTS%) do (
    echo Starting %%A...
    start /B %PYTHON_EXEC% -m agents.%%A.main > logs\%%A.log 2>&1
)

echo ========================================================
echo All 13 Agents are starting in the background!
echo LLM Instance: 1 (Shared across all agents via Ollama)
echo Logs are available in the 'ai-service\logs\' directory.
echo Triage Agent: http://localhost:8001
echo To stop them, you can close this terminal or use Task Manager.
echo ========================================================
