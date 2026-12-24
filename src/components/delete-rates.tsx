"use client";
import { useState } from "react";
import { Dialog, Problem } from "./fields";
import { api } from "./workspace/store";

export function DeleteRates({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = () => api(`/api/rates/${id}`, "DELETE").then(() => location.assign("/rates"), (e: Error) => setError(e.message));
  return (
    <>
      <button type="button" className="link-btn text-[15px] !text-bad" onClick={() => setOpen(true)}>Delete</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Delete ${name}?`}>
        <p className="mt-2">Bids that use these rates keep their own copy, so their prices don&apos;t change.</p>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setOpen(false)}>Keep</button><button type="button" className="btn !bg-bad" onClick={remove}>Delete</button></div>
      </Dialog>
    </>
  );
}
