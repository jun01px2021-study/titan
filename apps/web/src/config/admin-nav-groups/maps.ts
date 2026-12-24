import { ListOrderedIcon, MapIcon, MapPlusIcon } from "lucide-react";

import { MISSION_SUBMISSIONS_NAV_ITEM } from "@/components/admin/mission-submissions/mission-submissions-nav";
import { MAP_WEEK_NAV_ITEM } from "@/components/servers/admin/map-week/map-week-nav";
import { MISSION_POOLS_NAV_ITEM } from "@/components/servers/admin/mission-pools/mission-pools-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** Which maps and missions there are, and where they play. */
export const MAPS_NAV: AdminNavGroup = {
	icon: MapIcon,
	items: [
		{
			description: "Map requests from players, and the map library",
			href: "/admin/servers/maps",
			icon: MapIcon,
			minRole: "mod",
			queue: "mapRequests",
			title: "Maps",
		},
		{
			description: "Upload a map or take one from the Workshop",
			href: "/admin/servers/map-adds",
			icon: MapPlusIcon,
			minRole: "mod",
			title: "Add maps",
		},
		{
			description: "Which maps play, and on which servers",
			href: "/admin/servers/map-pools",
			icon: ListOrderedIcon,
			minRole: "mod",
			title: "Map pools",
		},
		MAP_WEEK_NAV_ITEM,
		MISSION_SUBMISSIONS_NAV_ITEM,
		MISSION_POOLS_NAV_ITEM,
	],
	title: "Maps and missions",
};
