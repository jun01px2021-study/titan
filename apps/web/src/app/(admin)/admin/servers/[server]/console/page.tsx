import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { ConsolePage } from "@/components/servers/admin/console/console-page";

export const metadata: Metadata = { title: "Live console · Servers admin" };

/** A server's number, or its id. */
const SERVER_RE = /^[\w-]{1,40}$/;

/**
 * The live console of a game server (titantf/titan#1748). The API decides what
 * a moderator may do here; players never get past the role.
 */
export default async function Page({
	params,
}: {
	params: Promise<{ server: string }>;
}) {
	const { server } = await params;
	if (!SERVER_RE.test(server)) {
		notFound();
	}
	const me = await requireAdminRole("mod", `/admin/servers/${server}/console`);
	return (
		<ConsolePage canRoot={hasRole(me.user.role, "root")} server={server} />
	);
}
