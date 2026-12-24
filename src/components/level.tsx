import type { Check } from "@/lib/checks/run";
import { Alert, Check as Good, Stop } from "./icons";

/** How a check looks. Shared by the server-rendered landing page and the workspace. */
export const levelStyle: Record<Check["level"], { icon: React.ReactNode; color: string; name: string }> = {
  fix: { icon: <Stop />, color: "text-bad", name: "Fix" },
  review: { icon: <Alert />, color: "text-warn", name: "Look at" },
  pass: { icon: <Good />, color: "text-accent", name: "Good" },
};
