import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TryBid } from "@/components/capture/try-bid";
import { Page } from "@/components/page";
import { ptwReady } from "@/lib/addons/ptw/connection";
import { signUpOpen } from "@/lib/server/accounts";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Price" };
export const dynamic = "force-dynamic";

export default async function TryPage({ params }: { params: Promise<{ id: string }> }) {
  if (await currentMember()) redirect("/pipeline");
  return <Page member={null} wide><TryBid id={(await params).id} ptw={ptwReady()} signUp={signUpOpen()} /></Page>;
}
