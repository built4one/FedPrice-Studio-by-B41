import type { Metadata } from "next";
import { Partners } from "@/components/capture/partners";
import { Page } from "@/components/page";
import { captureData } from "@/lib/server/capture";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Suppliers and partners" };
export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  const member = await currentMember();
  return <Page member={member}><Partners data={member && (await captureData(member))} /></Page>;
}
