"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 py-20">
      <h1 className="text-2xl">Something went wrong</h1>
      <p className="mt-2">The problem is on our side. Your saved bids are not affected.</p>
      <button type="button" className="btn mt-5" onClick={reset}>Try again</button>
    </main>
  );
}
