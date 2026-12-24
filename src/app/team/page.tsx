import type { Metadata } from "next";
import { Page } from "@/components/page";
import { TeamLinks } from "@/components/team-links";
import { requireMember } from "@/lib/server/session";
import { listPeople } from "@/lib/server/team";

export const metadata: Metadata = { title: "Team" };

export default async function Team() {
  const member = await requireMember();
  const people = await listPeople(member);
  return (
    <Page member={member}>
      <h1 className="text-2xl">Team</h1>
      <p className="mt-1 text-soft">Everyone here can see and edit every bid and rate in {member.workspace}. Only owners can approve a price or invite people.</p>
      <TeamLinks people={people} owner={member.role === "owner"} me={member.userId} />
    </Page>
  );
}
