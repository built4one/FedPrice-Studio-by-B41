"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { withLog } from "@/lib/capture/plan";
import { toIndex, type Index } from "@/lib/capture/search";
import { bidFrom } from "@/lib/capture/to-bid";
import { emptyProfile, Opportunity, Partner, Profile, type Saved, type SavedOpportunity } from "@/lib/capture/types";
import { calculate } from "@/lib/engine/calculate";
import { newId } from "@/lib/engine/new-bid";
import { Bid } from "@/lib/engine/types";
import type { NoticeList } from "@/lib/capture/notices";
import { api } from "../workspace/store";
import { CAPTURE_KEY as KEY } from "./saved-here";

/** What the server hands a signed-in person's page. Visitors get null and use this browser's storage. */
export interface CaptureData {
  profile: { rev: number; doc: Profile };
  opportunities: SavedOpportunity[];
  partners: Array<Saved<Partner>>;
}
export interface Me {
  name: string;
  company: string;
}

export const bidKey = (id: string) => `fedprice-bid-${id}`;
const Kept = <T extends z.ZodType>(doc: T) => z.object({ id: z.string(), rev: z.number(), updatedAt: z.string(), doc });
const Link = z.object({ id: z.string(), status: z.enum(["draft", "approved", "submitted", "won", "lost"]), total: z.number() }).nullable();
const Local = z.object({ profile: Profile, opportunities: z.array(Kept(Opportunity).extend({ bid: Link })), partners: z.array(Kept(Partner)) });
export type Local = z.infer<typeof Local>;

export function readLocal(): Local {
  try {
    const r = Local.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    if (r.success) return r.data;
  } catch {
    // Private windows can refuse storage. Saving then says so.
  }
  return { profile: emptyProfile(), opportunities: [], partners: [] };
}
function writeLocal(fn: (d: Local) => Local): Local {
  const next = fn(readLocal());
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    throw new Error("This browser won't let the page save anything. Turn off private browsing, or make room by removing old items.");
  }
  return next;
}
export function clearLocal() {
  for (const o of readLocal().opportunities) localStorage.removeItem(bidKey(o.id));
  localStorage.removeItem(KEY);
}
export function readLocalBid(id: string): Bid | null {
  try {
    const r = Bid.safeParse(JSON.parse(localStorage.getItem(bidKey(id)) ?? "null"));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
export function writeLocalBid(id: string, bid: Bid) {
  localStorage.setItem(bidKey(id), JSON.stringify(bid));
  writeLocal((d) => ({ ...d, opportunities: d.opportunities.map((o) => (o.id === id ? { ...o, bid: { id, status: "draft", total: calculate(bid).total.price } } : o)) }));
}

export interface Capture {
  /** False for the moment before this browser's storage has been read. */
  ready: boolean;
  signedIn: boolean;
  profile: Profile;
  opportunities: SavedOpportunity[];
  partners: Array<Saved<Partner>>;
  saveProfile: (p: Profile) => Promise<void>;
  add: (o: Opportunity) => Promise<string>;
  /** Saves and gives back the copy that was kept, with its history written by the server. */
  save: (id: string, doc: Opportunity) => Promise<Opportunity>;
  remove: (id: string) => Promise<void>;
  /** Opens the price for an opportunity, starting one when there is none. Gives back its address. */
  price: (id: string) => Promise<string>;
  addPartner: (p: Partner) => Promise<string>;
  savePartner: (id: string, p: Partner) => Promise<void>;
  removePartner: (id: string) => Promise<void>;
}

const now = () => new Date().toISOString();
export const BLANK: CaptureData = { profile: { rev: 0, doc: emptyProfile() }, opportunities: [], partners: [] };

export function useCapture(server: CaptureData | null): Capture {
  const signedIn = server !== null;
  const [data, setData] = useState<CaptureData>(server ?? BLANK);
  const [ready, setReady] = useState(signedIn);
  const latest = useRef(data);
  latest.current = data;
  useEffect(() => {
    if (signedIn) return;
    const load = () => {
      const d = readLocal();
      setData({ profile: { rev: 0, doc: d.profile }, opportunities: d.opportunities, partners: d.partners });
      setReady(true);
    };
    load();
    // Another tab may be open on the same pipeline.
    const sync = (e: StorageEvent) => e.key === KEY && load();
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, [signedIn]);

  const local = useCallback((fn: (d: Local) => Local) => {
    const d = writeLocal(fn);
    setData({ profile: { rev: 0, doc: d.profile }, opportunities: d.opportunities, partners: d.partners });
  }, []);

  const actions = useMemo<Omit<Capture, "ready" | "signedIn" | "profile" | "opportunities" | "partners">>(() => {
    const find = (id: string) => {
      const o = latest.current.opportunities.find((x) => x.id === id);
      if (!o) throw new Error("That opportunity is no longer here.");
      return o;
    };
    const put = (id: string, patch: Partial<SavedOpportunity>) => setData((d) => ({ ...d, opportunities: d.opportunities.map((o) => (o.id === id ? { ...o, ...patch, updatedAt: now() } : o)) }));
    if (signedIn)
      return {
        saveProfile: async (doc) => {
          const { rev } = await api<{ rev: number }>("/api/profile", "PUT", { rev: latest.current.profile.rev, doc });
          setData((d) => ({ ...d, profile: { rev, doc } }));
        },
        add: async (doc) => {
          // When a teammate saved the same notice first, this gives back theirs.
          const { id } = await api<{ id: string; existing: boolean }>("/api/opportunities", "POST", { doc });
          setData((d) => (d.opportunities.some((o) => o.id === id) ? d : { ...d, opportunities: [{ id, rev: 1, doc, bid: null, updatedAt: now() }, ...d.opportunities] }));
          return id;
        },
        save: async (id, doc) => {
          const r = await api<{ rev: number; doc: Opportunity }>(`/api/opportunities/${id}`, "PUT", { rev: find(id).rev, doc });
          // The next save can start before React has drawn this one, and it needs the new number.
          latest.current = { ...latest.current, opportunities: latest.current.opportunities.map((o) => (o.id === id ? { ...o, ...r } : o)) };
          put(id, r);
          return r.doc;
        },
        remove: async (id) => {
          await api(`/api/opportunities/${id}`, "DELETE");
          setData((d) => ({ ...d, opportunities: d.opportunities.filter((o) => o.id !== id) }));
        },
        price: async (id) => `/bids/${(await api<{ id: string }>(`/api/opportunities/${id}/bid`, "POST", {})).id}`,
        addPartner: async (doc) => {
          const { id } = await api<{ id: string }>("/api/partners", "POST", { doc });
          setData((d) => ({ ...d, partners: [...d.partners, { id, rev: 1, doc, updatedAt: now() }] }));
          return id;
        },
        savePartner: async (id, doc) => {
          const { rev } = await api<{ rev: number }>(`/api/partners/${id}`, "PUT", { rev: latest.current.partners.find((p) => p.id === id)?.rev ?? 0, doc });
          setData((d) => ({ ...d, partners: d.partners.map((p) => (p.id === id ? { ...p, rev, doc } : p)) }));
        },
        removePartner: async (id) => {
          await api(`/api/partners/${id}`, "DELETE");
          setData((d) => ({ ...d, partners: d.partners.filter((p) => p.id !== id) }));
        },
      };
    return {
      saveProfile: async (doc) => local((d) => ({ ...d, profile: doc })),
      add: async (doc) => {
        const have = doc.facts.noticeId && readLocal().opportunities.find((o) => o.doc.facts.noticeId === doc.facts.noticeId);
        if (have) return have.id;
        const id = newId("o");
        local((d) => ({ ...d, opportunities: [{ id, rev: 1, doc: withLog(null, doc, ""), bid: null, updatedAt: now() }, ...d.opportunities] }));
        return id;
      },
      save: async (id, doc) => {
        let kept = doc;
        local((d) => ({ ...d, opportunities: d.opportunities.map((o) => (o.id === id ? { ...o, doc: (kept = withLog(o.doc, doc, "")), updatedAt: now() } : o)) }));
        return kept;
      },
      remove: async (id) => {
        localStorage.removeItem(bidKey(id));
        local((d) => ({ ...d, opportunities: d.opportunities.filter((o) => o.id !== id) }));
      },
      price: async (id) => {
        if (!readLocalBid(id)) {
          const d = readLocal();
          const o = d.opportunities.find((x) => x.id === id);
          if (!o) throw new Error("That opportunity is no longer here.");
          writeLocalBid(id, bidFrom(o.doc, d.partners));
          local((x) => ({ ...x, opportunities: x.opportunities.map((y) => (y.id === id ? { ...y, doc: withLog(y.doc, { ...y.doc, stage: "bidding" }, "") } : y)) }));
        }
        return `/try/${id}`;
      },
      addPartner: async (doc) => {
        const id = newId("p");
        local((d) => ({ ...d, partners: [...d.partners, { id, rev: 1, doc, updatedAt: now() }] }));
        return id;
      },
      savePartner: async (id, doc) => local((d) => ({ ...d, partners: d.partners.map((p) => (p.id === id ? { ...p, doc, updatedAt: now() } : p)) })),
      removePartner: async (id) => local((d) => ({ ...d, partners: d.partners.filter((p) => p.id !== id) })),
    };
  }, [signedIn, local]);

  return { ready, signedIn, profile: data.profile.doc, opportunities: data.opportunities, partners: data.partners, ...actions };
}

/** Copies what a visitor saved in this browser into the company they just signed in to. Each piece leaves the browser once it has arrived, so a dropped connection never makes doubles. */
export async function moveIn(c: Capture): Promise<void> {
  for (const p of readLocal().partners) {
    if (p.rev === 0) continue; // Already moved by an earlier try.
    const { id } = await api<{ id: string }>("/api/partners", "POST", { doc: p.doc });
    writeLocal((d) => ({
      ...d,
      partners: d.partners.map((x) => (x.id === p.id ? { ...x, id, rev: 0 } : x)),
      opportunities: d.opportunities.map((o) => ({ ...o, doc: { ...o.doc, quotes: o.doc.quotes.map((q) => (q.partnerId === p.id ? { ...q, partnerId: id } : q)) } })),
    }));
  }
  for (const o of readLocal().opportunities) {
    await api("/api/opportunities", "POST", { doc: o.doc, bid: readLocalBid(o.id) ?? undefined });
    localStorage.removeItem(bidKey(o.id));
    writeLocal((d) => ({ ...d, opportunities: d.opportunities.filter((x) => x.id !== o.id) }));
  }
  const mine = readLocal().profile;
  if (JSON.stringify(c.profile) === JSON.stringify(emptyProfile())) await c.saveProfile(mine);
  clearLocal();
}

async function unzip<T>(path: string): Promise<T> {
  const r = await fetch(path).catch(() => { throw new Error("You appear to be offline. Check your connection."); });
  if (!r.ok || !r.body) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "The list could not be loaded. Try again.");
  return (await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json()) as T;
}

interface Shared {
  index: Index | null;
  error: string | null;
}
let state: Shared = { index: null, error: null };
let loadedAt = 0;
let loading = false;
const watchers = new Set<() => void>();
const set = (next: Shared) => {
  state = next;
  for (const w of watchers) w();
};
/** Loads the open notices once for every page that wants them. The full-text words arrive a moment after the list. */
async function load() {
  if (loading || (state.index?.words && Date.now() - loadedAt < 3_600_000)) return;
  loading = true;
  try {
    const list = toIndex(await unzip<NoticeList>("/api/notices"));
    if (list.version !== state.index?.version) set({ index: list, error: null });
    loadedAt = Date.now();
    const w = await unzip<{ version: string; words: string[] }>("/api/notices/words");
    // The two files are read apart, so a new day's list could have arrived in between.
    if (w.version === list.version) set({ index: { ...list, words: w.words }, error: null });
  } catch (e) {
    // Without the words, search still covers titles and the first lines.
    if (!state.index) set({ index: null, error: (e as Error).message });
  } finally {
    loading = false;
  }
}
export function useNotices(wanted = true): Shared & { retry: () => void } {
  const now = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => state, () => EMPTY);
  useEffect(() => {
    if (wanted) void load();
  }, [wanted]);
  return { ...now, retry: () => { set({ index: null, error: null }); void load(); } };
}
const EMPTY: Shared = { index: null, error: null };
