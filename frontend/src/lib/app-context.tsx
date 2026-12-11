"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, errorMessage, type Health, type Stats } from "./api";

type ApiState = "checking" | "online" | "waking" | "offline";
type Toast = { id: number; tone: "ok" | "bad"; text: string };
type ConfirmRequest = {
  title: string;
  body: string;
  confirmLabel: string;
  resolve: (ok: boolean) => void;
};

interface AppCtx {
  apiState: ApiState;
  health: Health | null;
  stats: Stats | null;
  /** Bumped after every mutation so pages can refetch. */
  version: number;
  refresh: () => void;
  toast: (text: string, tone?: "ok" | "bad") => void;
  confirm: (title: string, body: string, confirmLabel?: string) => Promise<boolean>;
  retryConnection: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [health, setHealth] = useState<Health | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmRequest | null>(null);
  const [attempt, setAttempt] = useState(0);
  const nextId = useRef(1);

  // Connect (with patience for free-tier cold starts), then keep stats fresh.
  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      api
        .health()
        .then((h) => {
          if (!alive) return;
          setHealth(h);
          setApiState("online");
          return api.stats().then((s) => alive && setStats(s));
        })
        .catch(() => {
          if (!alive) return;
          tries += 1;
          setApiState(tries < 12 ? "waking" : "offline");
          if (tries < 12) timer = setTimeout(tick, 5000);
        });
    };
    tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [attempt]);

  useEffect(() => {
    if (apiState !== "online") return;
    let alive = true;
    api
      .stats()
      .then((s) => alive && setStats(s))
      .catch(() => undefined);
    const iv = setInterval(() => {
      api
        .stats()
        .then((s) => alive && setStats(s))
        .catch(() => undefined);
    }, 15000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [apiState, version]);

  const toast = useCallback((text: string, tone: "ok" | "bad" = "ok") => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const confirm = useCallback(
    (title: string, body: string, confirmLabel = "Confirm") =>
      new Promise<boolean>((resolve) => setPendingConfirm({ title, body, confirmLabel, resolve })),
    [],
  );

  const value = useMemo<AppCtx>(
    () => ({
      apiState,
      health,
      stats,
      version,
      refresh: () => setVersion((v) => v + 1),
      toast,
      confirm,
      retryConnection: () => {
        setApiState("checking");
        setAttempt((a) => a + 1);
      },
    }),
    [apiState, health, stats, version, toast, confirm],
  );

  const close = (ok: boolean) => {
    pendingConfirm?.resolve(ok);
    setPendingConfirm(null);
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            {t.tone === "ok" ? <CheckCircle2 size={18} aria-hidden /> : <XCircle size={18} aria-hidden />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
      {pendingConfirm && (
        <div className="dialog-backdrop" onClick={() => close(false)}>
          <div
            className="card dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && close(false)}
          >
            <h2 id="confirm-title">{pendingConfirm.title}</h2>
            <p className="muted small">{pendingConfirm.body}</p>
            <div className="dialog-actions">
              <button className="btn btn-ghost" onClick={() => close(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" autoFocus onClick={() => close(true)}>
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export { errorMessage };
