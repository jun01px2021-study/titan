// Who asks for something of a sponsored server (./sponsored,
// ./sponsored-maps), and what they may do there. Read on every request.
import type { Context } from "hono";

import { type AppEnv, currentUser } from "../../lib/http";
import { staffActorOf } from "../../lib/staff-audit";
import {
	type SponsorCaller,
	sponsoredAccess,
} from "../../services/servers/sponsored/access";
import { sponsorLog } from "../../services/servers/sponsored/changes";

/** The signed-in person: the SteamID is the one of their own profile. */
export const callerOf = (c: Context<AppEnv>): SponsorCaller => ({
	id: currentUser(c).id,
	steamId: c.get("profile")?.steamId || null,
});

/** The caller's rights on this server and the log of what they do; or 404. */
export async function manage(c: Context<AppEnv>, serverId: string) {
	const access = await sponsoredAccess(callerOf(c), serverId);
	return { access, log: sponsorLog(staffActorOf(c), access) };
}
