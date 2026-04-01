import requests
import json

url = "http://localhost:8000/orchestrate"
payload = {
    "patient_id": "7df841eb-089f-4cda-ba13-1017787f2643",
    "symptoms": "Test symptoms",
    "severity": 5,
    "duration": 1,
    "age": 35,
    "sex": "Male",
    "conditions": [],
    "medications": []
}

try:
    response = requests.post(url, json=payload, timeout=5)
    print(f"Status: {response.status_code}")
    print(f"Response: {response.text}")
except Exception as e:
    print(f"Error: {e}")
