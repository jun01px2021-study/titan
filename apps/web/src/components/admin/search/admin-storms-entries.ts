// The parts of /admin/storms, for the console search (#1973). The anchors are
// the ids on that page (components/admin/storms).
import { CloudLightningIcon } from "lucide-react";

import type { AdminSetting } from "./admin-servers-config-entries";

export const STORMS_ENTRIES: readonly AdminSetting[] = [
	{
		anchor: "storms-settings",
		icon: CloudLightningIcon,
		keywords: "overcharge robots times a day length gap switch",
		minRole: "admin",
		page: "/admin/storms",
		sub: "Overcharge Storms · on or off, how many a day, how long",
		title: "Planned Storms",
	},
	{
		anchor: "storms-list",
		icon: CloudLightningIcon,
		keywords: "overcharge robots start now cancel end",
		minRole: "admin",
		page: "/admin/storms",
		sub: "Overcharge Storms · start one, or call one off",
		title: "Start or cancel a Storm",
	},
];
