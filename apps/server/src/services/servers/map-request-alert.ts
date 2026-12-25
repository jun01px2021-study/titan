// Tells staff that a player asked for a map (legacy maps.php): a card in the
// staff tickets channel on Discord (../support/discord.ts). Used when the
// servers settings name no map request webhook of their own. It links to the
// request's conversation; the player's reason and link stay on the site.
import type { MapRequestType } from "@hype/contracts/staff-maps-commands";
import { MAP_REQUEST_THREADS_PATH } from "@hype/contracts/support-sections";

import {
	alertStaff,
	DISCORD_COLORS,
	type StaffAlert,
} from "../support/discord";

interface MapRequest {
	mapName: string;
	/** Of its conversation. */
	number: number;
	type: MapRequestType;
}

export const mapRequestAlert = ({
	mapName,
	number,
	type,
}: MapRequest): StaffAlert => ({
	color: DISCORD_COLORS.created,
	path: `${MAP_REQUEST_THREADS_PATH}/${number}`,
	title: `New map request: ${mapName} (${type})`,
});

/** Never throws; the request is on the staff list either way. */
export function alertMapRequest(request: MapRequest): void {
	alertStaff(mapRequestAlert(request));
}
