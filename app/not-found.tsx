export default function NotFound() {
  return (
    <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-50">
      <h2 className="text-2xl font-bold">Page Not Found</h2>
      <p className="text-slate-500">Could not find requested resource</p>
    </div>
  );
}
