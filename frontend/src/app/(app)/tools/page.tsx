import type { Metadata } from "next";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = { title: "Tools" };

const MCP_CONFIG = `{
  "mcpServers": {
    "opspilot": {
      "command": "uv",
      "args": ["--directory", "/path/to/opspilot", "run",
               "python", "-m", "opspilot.mcp_server"]
    }
  }
}`;

type Prop = { type?: string; enum?: string[]; $ref?: string; anyOf?: Prop[]; default?: unknown };
type Defs = Record<string, Prop>;

function typeOf(p: Prop, defs: Defs): string {
  if (p.$ref) return typeOf(defs[p.$ref.split("/").pop() ?? ""] ?? {}, defs);
  if (p.enum) return p.enum.join(" | ");
  if (p.anyOf) return p.anyOf.map((a) => typeOf(a, defs)).filter((x) => x && x !== "null").join(" | ");
  return p.type ?? "any";
}

export default function Tools() {
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Tools</h1>
          <p>
            The seven tools the agent can use, served by an MCP server. The agent finds them with <code>list_tools</code> and
            calls them with <code>call_tool</code>. Ticket data is also readable as <code>tickets://open</code> and{" "}
            <code>ticket://&#123;id&#125;</code>.
          </p>
        </div>
      </div>
      <div className="layout-2">
        <div>
          {TOOLS.map((t) => {
            const props = Object.entries((t.input_schema.properties ?? {}) as Record<string, Prop>);
            const defs = ((t.input_schema as { $defs?: Defs }).$defs ?? {}) as Defs;
            const req = new Set(t.input_schema.required ?? []);
            return (
              <section key={t.name} className="doc-tool" aria-label={t.name}>
                <div>
                  <h3>{t.name}</h3>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    {t.description}
                  </p>
                  <p style={{ marginTop: 10 }}>
                    {t.side_effect ? <span className="tag change">changes data · needs approval</span> : <span className="tag">read only</span>}
                  </p>
                </div>
                <div className="sig">
                  {props.map(([k, p]) => (
                    <div key={k}>
                      {k}
                      {req.has(k) ? "" : <span className="opt">?</span>}: <span className="ty">{typeOf(p, defs)}</span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <aside style={{ position: "sticky", top: 92 }}>
          <div className="block-title">
            <h2>Use it from your own MCP client</h2>
          </div>
          <p className="small" style={{ margin: "14px 0", color: "var(--ink-2)" }}>
            Clone the repository, then add this to your client&apos;s configuration (Claude Desktop, for example):
          </p>
          <pre>{MCP_CONFIG}</pre>
          <p className="xs faint" style={{ marginTop: 12 }}>
            Tools that change data say so in their description, so an MCP client can ask before calling them.
          </p>
        </aside>
      </div>
    </>
  );
}
