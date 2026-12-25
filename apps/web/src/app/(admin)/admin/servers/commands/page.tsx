import type { Metadata } from "next";
import { Suspense } from "react";

import { requireAdminRole } from "@/components/admin/require-role";
import { CommandsAdmin } from "@/components/servers/admin/commands-admin";
import { canUse } from "@/config/admin-access";

export const metadata: Metadata = { title: "Chat commands" };

/** Commands manager: mods and up can look; the role of "chatCommands" (#498) edits. */
export default async function Page() {
	const me = await requireAdminRole("mod", "/admin/servers/commands");
	return (
		// The manager keeps its filters in the address bar (useSearchParams).
		<Suspense>
			<CommandsAdmin canEdit={canUse(me, "chatCommands")} />
		</Suspense>
	);
}
