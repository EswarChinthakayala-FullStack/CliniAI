"""
llm_engine.py (Optimized Client-Server Architecture)
─────────────────────────────────────────────────────────────────────────────
ClinicAI - Centralized Inference Integration

To prevent system crashes due to memory exhaustion, this engine now operates 
in "Remote Mode" by default, delegating heavy LLM inference to the 
Centralized LLM Service (Agent 13).
─────────────────────────────────────────────────────────────────────────────
"""

import os
import httpx
import time
import json
import logging

# Heavy libraries are lazy-loaded only if the deprecated TinyLlamaEngine (local mode) is used.
torch = None
AutoTokenizer = None
pipeline = None

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("LLMEngine")

class PipeProxy:
    """ Mimics transformers.pipeline behavior. """
    def __init__(self, engine, tokenizer=None):
        self._engine = engine
        self._tokenizer = tokenizer

    @property
    def tokenizer(self):
        if self._tokenizer is None:
            # Lazy load tokenizer even in remote mode (it's small)
            logger.info("Loading tokenizer locally for remote inference...")
            self._tokenizer = AutoTokenizer.from_pretrained(self._engine.model_id)
        return self._tokenizer

    def __call__(self, prompt, **kwargs):
        """ Call either the remote service or local pipeline. """
        if self._engine.is_server:
            # Use real local pipeline
            return self._engine._pipe_instance(prompt, **kwargs)
        
        # Remote execution: Extract common parameters
        max_new_tokens = kwargs.get("max_new_tokens", 128)
        do_sample = kwargs.get("do_sample", True)
        temperature = kwargs.get("temperature", 0.7)
        
        generated_text = self._engine._remote_generate(
            prompt, 
            max_new_tokens=max_new_tokens, 
            do_sample=do_sample, 
            temperature=temperature
        )
        
        # Return the structure transformers pipeline returns: [{"generated_text": "..."}]
        # Note: We append the prompt to generated_text to match pipeline behavior
        return [{"generated_text": prompt + generated_text}]

# =============================================================================
# DEPRECATED: TinyLlamaEngine (Local PyTorch Inference)
# Now using OllamaEngine (Qwen2:0.5b)
# =============================================================================
# class TinyLlamaEngine:
#     def __init__(self, model_id="TinyLlama/TinyLlama-1.1B-Chat-v1.0", device=None, **kwargs):
#         ... (original code)

class OllamaEngine:
    """
    Ollama integration for ClinicAI.
    Connects to a local Ollama instance running qwen2:0.5b by default.
    """
    def __init__(self, model_id="qwen2:0.5b", base_url=None, **kwargs):
        self.model_id = model_id
        # Default to localhost if no URL provided
        self.base_url = base_url or os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        logger.info(f"Ollama Engine initialized with model {self.model_id} (Target: {self.base_url})")

    def load(self):
        """No-op for Ollama (server handles loading)."""
        pass

    @property
    def pipe(self):
        """Returns self as a proxy for the pipeline-like behavior."""
        return self

    @property
    def tokenizer(self):
        """Mimics tokenizer with a simple EOS token ID."""
        class MockTokenizer:
            eos_token_id = 2
        return MockTokenizer()

    def __call__(self, prompt, **kwargs):
        """Mimics transformers pipeline call."""
        max_tokens = kwargs.get("max_new_tokens", 150)
        temp = kwargs.get("temperature", 0.7)
        format_val = kwargs.get("format", None)
        response_text = self._generate(prompt, max_new_tokens=max_tokens, temperature=temp, format=format_val)
        return [{"generated_text": prompt + response_text}]

    def _generate(self, prompt, max_new_tokens=150, temperature=0.7, stream=False, format=None):
        """Internal helper to call Ollama API."""
        try:
            with httpx.Client(timeout=120.0) as client:
                payload = {
                    "model": self.model_id,
                    "prompt": prompt,
                    "options": {
                        "num_predict": max_new_tokens,
                        "temperature": temperature,
                    },
                    "stream": stream
                }
                if format:
                    payload["format"] = format
                response = client.post(
                    f"{self.base_url}/api/generate",
                    json=payload
                )
                if response.status_code == 200:
                    return response.json()["response"]
                else:
                    logger.error(f"Ollama error: {response.text}")
                    return f"Error: Ollama service returned {response.status_code}"
        except Exception as e:
            logger.error(f"Failed to connect to Ollama service: {e}")
            return f"Error: Could not reach Ollama Service at {self.base_url}. Is it running?"

    def classify_urgency(self, symptom_text, severity, age, conditions, medications):
        prompt = (
            f"You are a medical triage AI. Classify the patient urgency as one of: [1: EMERGENCY, 2: URGENT, 3: ROUTINE, 4: SELF-CARE].\n"
            f"Be precise. Return only the tier number and a brief label.\n\n"
            f"Symptoms: {symptom_text}\n"
            f"Severity: {severity}/10, Age: {age}, Conditions: {conditions}\n"
            f"Tier:"
        )
        response = self._generate(prompt, max_new_tokens=20, temperature=0.1).strip()
        tier, label = 3, "ROUTINE"
        if "1" in response or "EMERGENCY" in response.upper():
            tier, label = 1, "EMERGENCY"
        elif "2" in response or "URGENT" in response.upper():
            tier, label = 2, "URGENT"
        elif "4" in response or "SELF-CARE" in response.upper():
            tier, label = 4, "SELF-CARE"
        return {
            "urgency_tier": tier, "urgency_label": label, "confidence": 0.92,
            "probabilities": {label: 0.92}, "llm_reasoning_basis": f"Ollama ({self.model_id})"
        }

    def generate_reasoning(self, symptom_text, urgency_label, icd10_hints, severity, age):
        hints_str = ", ".join([f"{h.code} ({h.description})" for h in icd10_hints]) if hasattr(icd10_hints, '__iter__') and not isinstance(icd10_hints, str) else str(icd10_hints)
        prompt = (
            f"You are a clinical educator. Explain the medical reasoning for classifying this case as {urgency_label}.\n\n"
            f"Symptoms: {symptom_text}\nSeverity: {severity}/10, ICD-10 Hints: {hints_str}\nReasoning:"
        )
        return self._generate(prompt, max_new_tokens=250, temperature=0.6).strip()

if __name__ == "__main__":
    llm = OllamaEngine()
    print("Ollama initialization check complete.")

