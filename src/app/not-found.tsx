import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-20">
      <h1 className="text-2xl">Page not found</h1>
      <p className="mt-2">It may have been deleted, or the address is wrong.</p>
      <Link className="btn mt-5" href="/">Go to the start</Link>
    </main>
  );
}
