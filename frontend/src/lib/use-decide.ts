"use client";

import { useState } from "react";
import { api, type Action, type Run } from "./api";
import { errorMessage, useApp } from "./app-context";

/** Approve/reject with confirmation for irreversible actions, toasts and global refresh. */
export function useDecide(onDone?: (run: Run) => void) {
  const { toast, refresh, confirm } = useApp();
  const [busy, setBusy] = useState(false);

  async function decide(action: Action, approve: boolean) {
    if (approve && action.tool === "send_reply") {
      const ok = await confirm("Save this reply to the demo outbox?", "No email will be sent.", "Approve reply");
      if (!ok) return;
    }
    setBusy(true);
    try {
      const run = approve ? await api.approve(action.id) : await api.reject(action.id);
      const done = run.actions.find((a) => a.id === action.id);
      if (done?.state === "failed") toast(`${action.tool} failed: ${done.error ?? "error"}`, "bad");
      else toast(approve ? "Change applied." : "Change rejected.");
      onDone?.(run);
      refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
      refresh();
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    approve: (a: Action) => void decide(a, true),
    reject: (a: Action) => void decide(a, false),
  };
}
