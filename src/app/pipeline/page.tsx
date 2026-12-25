import type { Metadata } from "next";
import { Pipeline } from "@/components/capture/pipeline";
import { Page } from "@/components/page";
import { signUpOpen } from "@/lib/server/accounts";
import { captureData } from "@/lib/server/capture";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Pipeline", description: "Decide what to bid on, plan the work, gather quotes and watch for changes on SAM.gov." };
export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const member = await currentMember();
  return <Page member={member}><Pipeline data={member && (await captureData(member))} signUp={signUpOpen()} /></Page>;
}
