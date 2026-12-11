import json

import httpx
from opspilot.agent.providers import OpenAICompatProvider


def test_openai_compatible_provider_request_shape(monkeypatch):
    seen = {}

    def handler(req: httpx.Request) -> httpx.Response:
        seen["url"] = str(req.url)
        seen["auth"] = req.headers["authorization"]
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"a": 1}'}}]})

    p = OpenAICompatProvider("llama-3.1-8b-instant", "https://example.test/v1", "k",
                             client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert p.complete([{"role": "user", "content": "hi"}]) == '{"a": 1}'
    assert seen["url"] == "https://example.test/v1/chat/completions"
    assert seen["auth"] == "Bearer k"
    assert seen["body"]["response_format"] == {"type": "json_object"}
    p.json_mode = False
    p.complete([{"role": "user", "content": "hi"}])
    assert "response_format" not in seen["body"]


def test_from_env(monkeypatch):
    monkeypatch.delenv("OPSPILOT_LLM_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    assert OpenAICompatProvider.from_env() is None
    monkeypatch.setenv("GROQ_API_KEY", "x")
    assert OpenAICompatProvider.from_env().base_url.endswith("/openai/v1")
