import { hasRole } from "@hype/auth/role-rank";
import { cleanHostPath } from "@hype/contracts/staff-server-hosts";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";

import { type HostPart, hostPartHref, hostPathOf } from "./host-links";
import { HostPage } from "./host-page";

/**
 * One page of a game server's machine. Mods see its status; the files and
 * backups pages are for admins and up, like the API.
 */
export async function HostRoute({
	part,
	steps,
	id,
}: {
	id: string;
	part: HostPart;
	/** The folder or file in the address, step by step. */
	steps?: string[];
}) {
	const path = cleanHostPath(hostPathOf(steps) ?? "..");
	const me = await requireAdminRole(
		part === "console" ? "mod" : "admin",
		hostPartHref(id, part, path ?? "")
	);
	if (!isObjectId(id) || path === null) {
		notFound();
	}
	return (
		<HostPage
			canAdmin={hasRole(me.user.role, "admin")}
			canRoot={hasRole(me.user.role, "root")}
			id={id}
			part={part}
			path={path}
		/>
	);
}
