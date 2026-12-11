import pytest
from opspilot.db import make_sessionmaker
from opspilot.seed import seed
from opspilot.tools_impl import ToolExecutor


@pytest.fixture()
def db_url(tmp_path):
    return f"sqlite:///{tmp_path}/test.db"


@pytest.fixture()
def sm(db_url):
    s = make_sessionmaker(db_url)
    seed(s)
    return s


@pytest.fixture()
def executor(sm):
    return ToolExecutor(sm)
