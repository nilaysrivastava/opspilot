"use client";

import { ArrowRight, Loader2 } from "lucide-react";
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

export function Composer({ onRun, initial = "" }: { onRun: (run: Run) => void; initial?: string }) {
  const { toast, refresh, apiState } = useApp();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = apiState === "online";

  async function submit(value: string) {
    const v = value.trim();
    if (v.length < 3) {
      setError("Write a few words, for example “Triage T-1006”.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const run = await api.createRun(v);
      onRun(run);
      refresh();
      if (run.status === "awaiting_approval") toast("Plan ready. Review it below.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="ask-label">
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(text);
        }}
      >
        <label id="ask-label" htmlFor="instruction">
          Tell OpsPilot what to do
        </label>
        <div className="composer-row">
          <textarea
            id="instruction"
            rows={1}
            value={text}
            maxLength={1000}
            aria-invalid={!!error}
            aria-describedby="ask-error"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit(text);
              }
            }}
            placeholder="Reply to T-1003 and apologise…"
          />
          <button className="btn btn-solid" disabled={busy || !ready} aria-label="Run">
            {busy ? <Loader2 size={18} className="spin" aria-hidden /> : <ArrowRight size={18} aria-hidden />}
            <span>{busy ? "Planning" : "Run"}</span>
          </button>
        </div>
      </form>
      {error && (
        <p id="ask-error" className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="suggest" aria-label="Examples">
        <span>Try</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            disabled={busy || !ready}
            onClick={() => {
              setText(ex);
              void submit(ex);
            }}
          >
            {ex}
          </button>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 14 }}>
        <kbd>Enter</kbd> to run, <kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line. Reading happens right away;
        anything that changes data waits for you.
      </p>
    </section>
  );
}
