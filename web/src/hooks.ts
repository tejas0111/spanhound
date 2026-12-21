import { useEffect, useState } from "react";
import { getDemo } from "./api";
import type { DemoBundle } from "./types";

export interface DemoState {
  data?: DemoBundle;
  error?: string;
  loading: boolean;
}

export function useDemo(): DemoState {
  const [state, setState] = useState<DemoState>({ loading: true });
  useEffect(() => {
    let alive = true;
    getDemo()
      .then((data) => alive && setState({ data, loading: false }))
      .catch((error: unknown) => {
        if (!alive) return;
        setState({
          loading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const listener = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);
  return reduced;
}
