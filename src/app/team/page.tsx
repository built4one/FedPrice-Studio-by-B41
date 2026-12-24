import type { Metadata } from "next";
import { Page } from "@/components/page";
import { TeamLinks } from "@/components/team-links";
import { query } from "@/lib/server/db";
import { requireMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Team" };

export default async function Team() {
  const member = await requireMember();
  const people = await query<{ id: string; name: string; email: string; role: string }>('select u.id, u.name, u.email, m.role from app.member m join app."user" u on u.id = m.user_id where m.workspace_id = $1 order by m.created_at', [member.workspaceId]);
  return (
    <Page member={member}>
      <h1 className="text-2xl">Team</h1>
      <p className="mt-1 text-soft">Everyone here can see and edit every bid and rate in {member.workspace}. Only owners can approve a price or invite people.</p>
      <TeamLinks people={people} owner={member.role === "owner"} me={member.userId} />
    </Page>
  );
}
