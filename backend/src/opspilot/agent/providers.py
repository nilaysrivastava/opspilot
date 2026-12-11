"""Chat-model providers. Tests use MockProvider; no paid key is ever required."""

from __future__ import annotations

import os
from collections.abc import Callable
from typing import Any, Protocol

import httpx

Message = dict[str, str]


class ChatProvider(Protocol):
    name: str

    def complete(self, messages: list[Message]) -> str: ...


class MockProvider:
    """Deterministic provider: returns canned output or the result of a function."""

    name = "mock"

    def __init__(self, respond: str | Callable[[list[Message]], str]):
        self.respond = respond
        self.calls: list[list[Message]] = []

    def complete(self, messages: list[Message]) -> str:
        self.calls.append(messages)
        return self.respond(messages) if callable(self.respond) else self.respond


class OpenAICompatProvider:
    """Any OpenAI-compatible /chat/completions endpoint (e.g. Groq's free tier)."""

    def __init__(self, model: str, base_url: str, api_key: str,
                 client: httpx.Client | None = None, temperature: float = 0.0,
                 json_mode: bool = True):
        self.model = model
        self.name = f"openai_compat:{model}"
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.temperature = temperature
        self.json_mode = json_mode
        self.client = client or httpx.Client(timeout=60)

    @classmethod
    def from_env(cls) -> OpenAICompatProvider | None:
        key = os.environ.get("OPSPILOT_LLM_API_KEY") or os.environ.get("GROQ_API_KEY")
        if not key:
            return None
        return cls(
            model=os.environ.get("OPSPILOT_LLM_MODEL", "llama-3.1-8b-instant"),
            base_url=os.environ.get("OPSPILOT_LLM_BASE_URL", "https://api.groq.com/openai/v1"),
            api_key=key,
        )

    def complete(self, messages: list[Message]) -> str:
        body: dict[str, Any] = {"model": self.model, "messages": messages,
                                "temperature": self.temperature}
        if self.json_mode:
            body["response_format"] = {"type": "json_object"}
        r = self.client.post(f"{self.base_url}/chat/completions",
                             headers={"Authorization": f"Bearer {self.api_key}"}, json=body)
        r.raise_for_status()
        data: dict[str, Any] = r.json()
        return str(data["choices"][0]["message"]["content"])


class LocalHFProvider:
    """Runs a small instruct model locally with transformers (greedy decoding)."""

    def __init__(self, model_id: str = "Qwen/Qwen2.5-0.5B-Instruct", max_new_tokens: int = 320):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self.torch = torch
        self.name = f"local:{model_id.split('/')[-1]}"
        self.tok = AutoTokenizer.from_pretrained(model_id)
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        dtype = torch.float16 if self.device == "mps" else torch.float32
        self.model = AutoModelForCausalLM.from_pretrained(model_id, dtype=dtype)
        self.model.to(self.device).eval()
        self.max_new_tokens = max_new_tokens

    def complete(self, messages: list[Message]) -> str:
        prompt = self.tok.apply_chat_template(messages, tokenize=False,
                                              add_generation_prompt=True)
        enc = self.tok(prompt, return_tensors="pt").to(self.device)
        with self.torch.no_grad():
            out = self.model.generate(**enc, max_new_tokens=self.max_new_tokens,
                                      do_sample=False, pad_token_id=self.tok.eos_token_id)
        return str(self.tok.decode(out[0][enc["input_ids"].shape[1]:], skip_special_tokens=True))
