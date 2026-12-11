"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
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
  const input = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = apiState === "online";

  async function submit(value: string) {
    if (!ready || inFlight.current) return;
    const v = value.trim();
    if (v.length < 3) {
      setError("Write a few words, for example “Triage T-1006”.");
      return;
    }
    inFlight.current = true;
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
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="command-panel" aria-labelledby="ask-label">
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
            ref={input}
            rows={1}
            value={text}
            maxLength={1000}
            aria-invalid={!!error}
            aria-describedby={error ? "ask-error ask-hint" : "ask-hint"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit(text);
              }
            }}
            placeholder="Reply to T-1003 and apologise…"
          />
          <button className="btn btn-solid" disabled={busy || !ready || text.trim().length < 3}>
            {busy ? <Loader2 size={18} className="spin" aria-hidden /> : <ArrowRight size={18} aria-hidden />}
            <span>{busy ? "Planning…" : "Run"}</span>
          </button>
        </div>
      </form>
      {busy && <p className="sr-only" role="status">Planning your request.</p>}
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
            disabled={busy}
            onClick={() => {
              setText(ex);
              setError("");
              input.current?.focus();
            }}
          >
            {ex === "Close all open tickets" ? "Try a blocked request" : ex}
          </button>
        ))}
      </div>
      <p className="hint" id="ask-hint">
        <kbd>Enter</kbd> to run · <kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line
      </p>
    </section>
  );
}
