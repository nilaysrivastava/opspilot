"use client";

import { Loader2 } from "lucide-react";
import { useApp } from "@/lib/app-context";

export function ApiNotice() {
  const { apiState, retryConnection } = useApp();
  if (apiState === "waking")
    return (
      <div className="notice" role="status">
        <Loader2 size={18} className="spin" aria-hidden />
        <span>
          Waking the demo server. It sleeps when nobody is using it, so the first load can take up to a minute.
        </span>
      </div>
    );
  if (apiState === "offline")
    return (
      <div className="notice bad" role="alert">
        <span className="grow">The demo server isn&apos;t responding right now.</span>
        <button className="btn btn-sm" onClick={retryConnection}>
          Try again
        </button>
      </div>
    );
  return null;
}
