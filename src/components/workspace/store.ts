"use client";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { runChecks, type Check } from "@/lib/checks/run";
import { calculate } from "@/lib/engine/calculate";
import type { Bid, Result } from "@/lib/engine/types";

interface State {
  bid: Bid;
  past: Bid[];
  future: Bid[];
  key: string | null;
  at: number;
}
type Action = { type: "change"; fn: (b: Bid) => Bid; key: string | null; at: number } | { type: "undo" } | { type: "redo" } | { type: "replace"; bid: Bid };

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "change": {
      const bid = a.fn(s.bid);
      if (bid === s.bid) return s;
      // Typing in one field is one step, not one per keystroke.
      const same = a.key !== null && a.key === s.key && a.at - s.at < 1500;
      return { bid, past: same ? s.past : [...s.past.slice(-79), s.bid], future: [], key: a.key, at: a.at };
    }
    case "undo":
      return s.past.length ? { bid: s.past.at(-1)!, past: s.past.slice(0, -1), future: [s.bid, ...s.future], key: null, at: 0 } : s;
    case "redo":
      return s.future.length ? { bid: s.future[0], past: [...s.past, s.bid], future: s.future.slice(1), key: null, at: 0 } : s;
    case "replace":
      return { bid: a.bid, past: [...s.past.slice(-79), s.bid], future: [], key: null, at: 0 };
  }
}

export type Change = (fn: (b: Bid) => Bid, key?: string) => void;

export interface BidStore {
  bid: Bid;
  result: Result;
  checks: Check[];
  /** Total before the last change, to show what it did. */
  before: number | null;
  change: Change;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useBid(initial: Bid, locked: boolean): BidStore {
  const [s, dispatch] = useReducer(reducer, { bid: initial, past: [], future: [], key: null, at: 0 });
  const result = useMemo(() => calculate(s.bid), [s.bid]);
  const checks = useMemo(() => runChecks(s.bid, result), [s.bid, result]);
  const previous = s.past.at(-1);
  const before = useMemo(() => (previous ? calculate(previous).total.price : null), [previous]);
  const change = useCallback<Change>((fn, key) => {
    if (!locked) dispatch({ type: "change", fn, key: key ?? null, at: Date.now() });
  }, [locked]);
  const undo = useCallback(() => !locked && dispatch({ type: "undo" }), [locked]);
  const redo = useCallback(() => !locked && dispatch({ type: "redo" }), [locked]);
  return { bid: s.bid, result, checks, before, change, undo, redo, canUndo: !locked && s.past.length > 0, canRedo: !locked && s.future.length > 0 };
}

export type SaveState = { kind: "saved" } | { kind: "saving" } | { kind: "waiting" } | { kind: "failed"; message: string; final: boolean };

/** Saves a moment after typing stops. One save runs at a time, and a newer change waits its turn. */
export function useAutosave<T>(doc: T, save: (doc: T) => Promise<void>, enabled: boolean): { state: SaveState; flush: () => Promise<boolean> } {
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const saved = useRef(doc);
  const latest = useRef(doc);
  const running = useRef<Promise<boolean> | null>(null);
  const stopped = useRef(false);
  latest.current = doc;

  const flush = useCallback(async (): Promise<boolean> => {
    if (running.current) await running.current;
    if (stopped.current) return false;
    if (saved.current === latest.current) return true;
    const next = latest.current;
    setState({ kind: "saving" });
    const run = save(next).then(
      () => {
        saved.current = next;
        setState(latest.current === next ? { kind: "saved" } : { kind: "waiting" });
        return true;
      },
      (e: unknown) => {
        const final = e instanceof ApiError && (e.status === 409 || e.status === 423 || e.status === 401 || e.status === 404);
        stopped.current = final;
        setState({ kind: "failed", message: e instanceof Error ? e.message : "This could not be saved.", final });
        return false;
      },
    );
    running.current = run;
    const ok = await run;
    running.current = null;
    return ok && saved.current !== latest.current ? flush() : ok;
  }, [save]);

  useEffect(() => {
    if (!enabled || saved.current === doc || stopped.current) return;
    setState((x) => (x.kind === "saving" ? x : { kind: "waiting" }));
    const t = setTimeout(() => void flush(), 900);
    return () => clearTimeout(t);
  }, [doc, enabled, flush]);

  // Following a link inside the app ends the wait, so save on the way out.
  const last = useRef(flush);
  last.current = flush;
  useEffect(() => {
    if (enabled) return () => void last.current();
  }, [enabled]);

  // Try again on its own after a dropped connection.
  useEffect(() => {
    if (state.kind !== "failed" || state.final) return;
    const t = setTimeout(() => void flush(), 8000);
    return () => clearTimeout(t);
  }, [state, flush]);

  useEffect(() => {
    if (!enabled || state.kind === "saved") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [enabled, state.kind]);

  return { state, flush };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Calls this app's API and turns every failure into a sentence worth showing. */
export async function api<T>(path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { method, ...(body === undefined ? {} : body instanceof FormData ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  } catch {
    throw new ApiError("You appear to be offline. Check your connection.", 0);
  }
  const data = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !data) throw new ApiError(data?.error ?? "Something went wrong on our side. Try again.", r.status);
  return data;
}
