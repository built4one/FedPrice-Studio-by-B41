const base = { width: 18, height: 18, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const Check = () => <svg {...base}><path d="m4 10.5 4 4 8-9" /></svg>;
export const Alert = () => <svg {...base}><path d="M10 3 2.5 16.5h15L10 3Z" /><path d="M10 8.5v3.5M10 14.4v.1" /></svg>;
export const Stop = () => <svg {...base}><circle cx="10" cy="10" r="7.5" /><path d="M10 6v5M10 13.9v.1" /></svg>;
export const Chevron = ({ open }: { open: boolean }) => <svg {...base} style={{ transform: open ? "rotate(180deg)" : undefined }}><path d="m5 7.5 5 5 5-5" /></svg>;
export const Undo = () => <svg {...base}><path d="M7.5 4 3.5 8l4 4" /><path d="M3.5 8H12a4.5 4.5 0 0 1 0 9H8" /></svg>;
export const Redo = () => <svg {...base}><path d="m12.5 4 4 4-4 4" /><path d="M16.5 8H8a4.5 4.5 0 0 0 0 9h4" /></svg>;
export const Lock = () => <svg {...base}><rect x="4" y="9" width="12" height="8" rx="1.5" /><path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" /></svg>;
export const Close = () => <svg {...base}><path d="m5 5 10 10M15 5 5 15" /></svg>;
export const File = () => <svg {...base}><path d="M5 2.5h6.5L15 6v11.5H5z" /><path d="M11.5 2.5V6H15M7.5 10h5M7.5 13h5" /></svg>;
