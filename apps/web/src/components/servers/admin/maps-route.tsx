import { getMe } from "@/lib/session";

import { AdminShell } from "./admin-shell";
import { MapsAdmin } from "./maps-admin";

/** /admin/servers/maps and its library page: both draw the tab of the address. */
export async function MapsAdminRoute() {
	const me = await getMe();
	return (
		<AdminShell
			description="Map requests from players, and the map library the Maps page shows."
			minRole="mod"
			title="Maps"
		>
			<MapsAdmin role={me?.user.role ?? "user"} />
		</AdminShell>
	);
}
