"use client";

import { useEffect, useState } from "react";
import { errorMessage, useApp } from "./app-context";

/** Fetch when the API is online and again after any mutation (app `version`). */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const { apiState, version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (apiState !== "online") return;
    let alive = true;
    load()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError("");
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiState, version, ...deps]);
  return { data, error, setData };
}
