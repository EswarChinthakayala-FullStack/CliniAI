from fastapi import APIRouter, HTTPException, Body, Query
from typing import Dict, Any, List
from .ehr_manager import EHRManager, AccessRole
from .models import ClinicalNote

router = APIRouter(prefix="/notes")
manager = EHRManager()

@router.get("/{patient_id}")
async def get_patient_notes(patient_id: str, requester: str = Query("ExternalAgent")):
    """Get all notes for a patient."""
    notes = manager._notes.get(patient_id, [])
    return notes

@router.post("/{patient_id}")
async def create_note(patient_id: str, note_data: dict = Body(...), requester: str = Query("ExternalAgent")):
    """Create a new clinical note."""
    try:
        note = manager.write_note(patient_id, note_data, requester, AccessRole.DOCTOR)
        return note
    except Exception as e:
        raise HTTPException(status_code=403, detail=str(e))

@router.put("/{note_id}")
async def update_note(note_id: str, note_data: dict = Body(...), requester: str = Query("ExternalAgent")):
    """Update an existing note."""
    success = manager.update_note(note_id, note_data, requester, AccessRole.DOCTOR)
    if not success:
        raise HTTPException(status_code=404, detail="Note not found or update failed")
    return {"status": "success"}

@router.delete("/{note_id}")
async def delete_note(note_id: str, requester: str = Query("ExternalAgent")):
    """Delete a note."""
    success = manager.delete_note(note_id, requester, AccessRole.DOCTOR)
    if not success:
        raise HTTPException(status_code=404, detail="Note not found or deletion failed")
    return {"status": "success"}
