import pytest
from opspilot.agent.routers import ARTIFACTS


def test_tfidf_router_artifact():
    from opspilot.agent.routers import TfidfRouter

    r = TfidfRouter()
    assert r.predict("please close T-1004, it's fixed")[0] == "close_ticket"


@pytest.mark.ml
def test_lora_router_artifact():
    pytest.importorskip("peft")
    if not (ARTIFACTS / "lora_router" / "router_meta.json").exists():
        pytest.skip("LoRA adapter not trained (run ml/train_router.py)")
    from opspilot.agent.routers import LoraRouter

    r = LoraRouter()
    assert r.predict("escalate T-1006, production is down")[0] == "escalate_ticket"
    assert r.predict("what's the weather in Paris")[0] == "out_of_scope"
