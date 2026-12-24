import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { RegistryPanel } from "@/components/servers/admin/registry-panel";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Game servers" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="The list of game servers and the key each one signs in with."
			minRole="admin"
			title="Game servers"
		>
			<RegistryPanel role={me?.user.role ?? "user"} />
		</AdminShell>
	);
}
