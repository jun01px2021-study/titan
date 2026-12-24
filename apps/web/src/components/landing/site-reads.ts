import type { HomeResponse } from "@/components/core/types";
import type { BrowserResponse } from "@/components/servers/types";
import { apiGet, apiGetOrNull } from "@/lib/api";
import { getFeatureSwitches } from "@/lib/feature-switches";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { getMapWeek } from "@/lib/map-week";

import type { LandingReads } from "./landing-reads";

/** The landing's API reads, for the pages that render it (`/` and /about). */
export const SITE_LANDING_READS: LandingReads = {
	home: () => apiGetOrNull<HomeResponse>("/api/core/home"),
	legends: getLegendsHunt,
	mapWeek: getMapWeek,
	servers: () => apiGet<BrowserResponse>("/api/servers"),
	switches: getFeatureSwitches,
};
