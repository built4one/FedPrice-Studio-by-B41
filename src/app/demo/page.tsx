import type { Metadata } from "next";
import { Demo } from "@/components/demo";
import { Page } from "@/components/page";
import { signUpOpen } from "@/lib/server/accounts";
import { ptwReady } from "@/lib/addons/ptw/connection";

export const metadata: Metadata = { title: "Sample bid", description: "Try FedPrice on a complete sample bid. No account needed." };
export const dynamic = "force-dynamic";

export default function DemoPage() {
  return <Page wide><Demo ptw={ptwReady()} signUp={signUpOpen()} /></Page>;
}
