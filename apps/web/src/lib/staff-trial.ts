// The pages of a feature staff try out before players get it (#848). The API
// asks the same for its routes (apps/server lib/flags.ts requireFlagOrStaff),
// so a page that opened by mistake would have nothing to show or to play.
import { hasRole } from "@hype/auth/role-rank";
import type { FeatureFlagKey } from "@hype/contracts/flag-keys";
import { notFound } from "next/navigation";

import { getFeatureFlags } from "@/lib/feature-flags";
import { getMe } from "@/lib/session";

/** `trial`: the flag is off, and the visitor is staff who may look anyway. */
export type FeatureAccess = "hidden" | "open" | "trial";

export function featureAccess(
	on: boolean,
	role: string | null | undefined
): FeatureAccess {
	if (on) {
		return "open";
	}
	return hasRole(role, "admin") ? "trial" : "hidden";
}

/**
 * For the layout of a feature behind `flag`: a 404 while it is off, but for
 * admins. True when they are the only ones who see the page (StaffTrialNote).
 */
export async function openOrStaffTrial(flag: FeatureFlagKey): Promise<boolean> {
	const on = (await getFeatureFlags())[flag];
	// Nobody is staff while the API does not answer: the page stays hidden.
	const me = on ? null : await getMe().catch(() => null);
	const access = featureAccess(on, me?.user.role);
	if (access === "hidden") {
		notFound();
	}
	return access === "trial";
}
