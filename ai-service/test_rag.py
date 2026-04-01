import sys
import os

# Add agent path
agent_path = r"e:\ClinicAI\ai-service\agents\agent_01_triage"
sys.path.append(agent_path)

from rag_manager import MedicalRAGManager

try:
    print("Initializing RAG Manager...")
    rag = MedicalRAGManager()
    
    count = rag.collection.count() if rag.collection else 0
    print(f"Current collection count: {count}")
    
    if count == 0:
        print("Forcing ingestion...")
        rag._ingest_kb()
        count = rag.collection.count()
        print(f"Count after ingestion: {count}")
    
    print("Testing retrieval for 'chest pain'...")
    ctx = rag.retrieve_context("chest pain")
    print(f"Context: {ctx[:200]}...")
except Exception as e:
    print(f"Error: {e}")
