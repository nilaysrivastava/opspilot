"use client";

import { Loader2, Play } from "lucide-react";
import { useState } from "react";
import { api, type Run } from "@/lib/api";
import { errorMessage, useApp } from "@/lib/app-context";

const EXAMPLES = [
  "Triage T-1006",
  "Reply to T-1003 and apologise for the lockout",
  "Escalate T-1002 to Ravi",
  "Find open tickets about refunds",
  "Close all open tickets",
];

export function Composer({ onRun }: { onRun: (run: Run) => void }) {
  const { toast, refresh, apiState } = useApp();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(value: string) {
    const v = value.trim();
    if (v.length < 3) {
      setError("Describe the task in a few words, e.g. “Triage T-1006”.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const run = await api.createRun(v);
      onRun(run);
      refresh();
      if (run.status === "awaiting_approval") toast("Plan ready. Review the steps waiting for approval.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-pad" aria-labelledby="composer-label">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(text);
        }}
      >
        <label id="composer-label" htmlFor="instruction" className="label">
          What should the agent do?
        </label>
        <textarea
          id="instruction"
          className="textarea"
          value={text}
          rows={2}
          maxLength={1000}
          aria-invalid={!!error}
          aria-describedby="composer-hint composer-error"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void submit(text);
            }
          }}
          placeholder="e.g. Reply to T-1003 and apologise for the lockout"
        />
        {error && (
          <p id="composer-error" className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="row" style={{ marginTop: 12, justifyContent: "space-between" }}>
          <span id="composer-hint" className="hint">
            Read-only steps run right away; changes wait for approval. <kbd>⌘</kbd> <kbd>Enter</kbd> to run.
          </span>
          <button className="btn btn-primary" disabled={busy || apiState !== "online"}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : <Play size={16} aria-hidden />}
            {busy ? "Planning…" : "Run agent"}
          </button>
        </div>
      </form>
      <div className="row" style={{ marginTop: 14, gap: 8 }} aria-label="Example instructions">
        <span className="xs subtle">Try:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            className="chip"
            disabled={busy || apiState !== "online"}
            onClick={() => {
              setText(ex);
              void submit(ex);
            }}
          >
            {ex}
          </button>
        ))}
      </div>
    </section>
  );
}
