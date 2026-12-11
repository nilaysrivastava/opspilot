import { Lock, PlugZap, Unlock } from "lucide-react";
import type { Metadata } from "next";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = { title: "MCP tools" };

const MCP_CONFIG = `{
  "mcpServers": {
    "opspilot": {
      "command": "uv",
      "args": ["--directory", "/path/to/opspilot", "run",
               "python", "-m", "opspilot.mcp_server"]
    }
  }
}`;

type Prop = { type?: string; enum?: string[]; description?: string; anyOf?: { type?: string; enum?: string[] }[] };

function typeOf(p: Prop): string {
  if (p.enum) return p.enum.join(" | ");
  if (p.anyOf) return p.anyOf.map((a) => (a.enum ? a.enum.join(" | ") : a.type)).filter((x) => x && x !== "null").join(" | ") + "?";
  return p.type ?? "any";
}

export default function Tools() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>MCP tools</h1>
          <p>
            The OpsPilot MCP server exposes these tools and the resources <code>tickets://open</code> and{" "}
            <code>ticket://&#123;id&#125;</code>. The agent is an MCP client: it discovers tools with <code>list_tools</code> and
            calls them over stdio. The schemas below come from the same shared package the server and agent use.
          </p>
        </div>
      </div>
      <div className="grid-2">
        <div className="stack">
          {TOOLS.map((t) => {
            const props = Object.entries((t.input_schema.properties ?? {}) as Record<string, Prop>);
            const req = new Set(t.input_schema.required ?? []);
            return (
              <section key={t.name} className="card card-pad stack" style={{ gap: 10 }} aria-label={t.name}>
                <div className="row">
                  <code className="tool-name grow">{t.name}</code>
                  {t.side_effect ? (
                    <span className="badge tone-side plain"><Lock size={12} aria-hidden /> needs approval</span>
                  ) : (
                    <span className="badge tone-ok plain"><Unlock size={12} aria-hidden /> read-only</span>
                  )}
                </div>
                <p className="small muted">{t.description}</p>
                <dl className="args">
                  {props.map(([k, p]) => (
                    <div key={k} style={{ display: "contents" }}>
                      <dt>{k}{req.has(k) ? "" : "?"}</dt>
                      <dd className="mono xs muted">{typeOf(p)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
        <section className="card card-pad stack" aria-labelledby="connect-title" style={{ position: "sticky", top: 20 }}>
          <div className="row"><PlugZap size={18} className="subtle" aria-hidden /><h2 id="connect-title">Use it from any MCP client</h2></div>
          <p className="small muted">Clone the repo and add this to your MCP client configuration (for example Claude Desktop):</p>
          <pre>{MCP_CONFIG}</pre>
          <p className="xs subtle">Side-effecting tools say so in their description, so MCP hosts can ask for confirmation.</p>
        </section>
      </div>
    </>
  );
}
