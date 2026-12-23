import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getFeatureSwitches } from "@/lib/feature-switches";

/** Where the builder sends visitors while it is off: the page with our HUDs. */
const OFF_TARGET = "/downloads";

/**
 * The HUD builder while the API's `hud` switch is on; a 307 to the downloads
 * while it is off (no HUD files on the server), so the page never shows a
 * builder that cannot build and an old link never ends on a 404. Temporary on
 * purpose: the same link opens the builder once the HUD files are there.
 * (The old /hud and /sfm/hud are permanent redirects to here: this is the
 * builder's home now.)
 */
export default async function HudLayout({ children }: { children: ReactNode }) {
	if (!(await getFeatureSwitches()).hud) {
		redirect(OFF_TARGET);
	}
	return children;
}
