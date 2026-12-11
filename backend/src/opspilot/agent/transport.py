"""How the agent reaches tools: over MCP (default) or in-process (fast unit tests)."""

from __future__ import annotations

import json
import os
import sys
from typing import Any, Protocol

from mcp import Client, StdioServerParameters

from ..tools_impl import ToolError, ToolExecutor


class ToolFailure(RuntimeError):
    pass


class ToolTransport(Protocol):
    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]: ...


class LocalTransport:
    def __init__(self, executor: ToolExecutor):
        self.executor = executor

    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        try:
            return self.executor.call(tool, args)
        except (ToolError, ValueError) as exc:
            raise ToolFailure(str(exc)) from exc


class McpTransport:
    """The agent as an MCP client: tools are discovered and invoked via the MCP protocol."""

    def __init__(self, client: Client):
        self.client = client
        self.tool_names: set[str] = set()

    @staticmethod
    def stdio_params(database_url: str) -> StdioServerParameters:
        return StdioServerParameters(
            command=sys.executable, args=["-m", "opspilot.mcp_server"],
            env={"OPSPILOT_DATABASE_URL": database_url,
                 **{k: v for k, v in os.environ.items()
                    if k.startswith("OPSPILOT_LLM_") or k == "GROQ_API_KEY"}},
        )

    async def discover(self) -> list[str]:
        result = await self.client.list_tools()
        self.tool_names = {t.name for t in result.tools}
        return sorted(self.tool_names)

    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        if self.tool_names and tool not in self.tool_names:
            raise ToolFailure(f"MCP server does not expose {tool}")
        res = await self.client.call_tool(tool, args)
        text = "".join(getattr(c, "text", "") for c in res.content)
        if res.is_error:
            raise ToolFailure(text)
        if isinstance(res.structured_content, dict):
            return res.structured_content
        return dict(json.loads(text))
