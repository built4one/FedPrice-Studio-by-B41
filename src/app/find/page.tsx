import type { Metadata } from "next";
import { Find } from "@/components/capture/find";
import { Page } from "@/components/page";
import { captureData } from "@/lib/server/capture";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Find work", description: "Search every open federal contract notice, see which ones you can bid on, and find contracts that are about to end. No account needed." };
export const dynamic = "force-dynamic";

export default async function FindPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [member, params] = await Promise.all([currentMember(), searchParams]);
  const start = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))).toString();
  return <Page member={member} wide><Find data={member && (await captureData(member))} start={start} /></Page>;
}
