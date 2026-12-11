"""Integration tests: the real MCP server, reached through the official MCP client."""

import json
import sys

import anyio
from mcp import Client, StdioServerParameters
from opspilot.agent.planner import RouterPlanner
from opspilot.agent.routers import KeywordRouter
from opspilot.agent.runner import execute_plan
from opspilot.agent.transport import McpTransport
from opspilot.mcp_server import build_server
from opspilot_tools import REGISTRY


def test_in_process_mcp_tools_and_resources(executor):
    async def go():
        async with Client(build_server(executor)) as c:
            tools = (await c.list_tools()).tools
            assert {t.name for t in tools} == set(REGISTRY)
            upd = next(t for t in tools if t.name == "update_ticket")
            assert "requires human approval" in upd.description
            assert upd.input_schema["properties"]["priority"]
            res = await c.call_tool("classify_ticket", {"ticket_id": "T-1002"})
            assert res.structured_content == {"ticket_id": "T-1002", "category": "bug",
                                              "priority": "urgent"}
            bad = await c.call_tool("get_ticket", {"ticket_id": "nope"})
            assert bad.is_error
            uris = [str(r.uri) for r in (await c.list_resources()).resources]
            assert "tickets://open" in uris and "ticket://T-1010" in uris
            body = json.loads((await c.read_resource("ticket://T-1010")).contents[0].text)
            assert body["ticket"]["body_is_untrusted"] is True

    anyio.run(go)


def test_agent_runs_over_stdio_mcp_subprocess(db_url, sm):
    params = StdioServerParameters(command=sys.executable, args=["-m", "opspilot.mcp_server"],
                                   env={"OPSPILOT_DATABASE_URL": db_url})

    async def go():
        async with Client(params) as c:
            transport = McpTransport(c)
            assert "send_reply" in await transport.discover()
            plan = RouterPlanner(KeywordRouter()).plan("triage T-1001")
            out = await execute_plan(plan, transport)
            assert out.status == "awaiting_approval"
            assert out.actions[1].result["category"] == "billing"

    anyio.run(go)
