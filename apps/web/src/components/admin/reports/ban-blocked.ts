import type { ReportedPlayer } from "@hype/contracts/admin-report-player";

import {
	canModerate,
	type Viewer,
} from "@/components/admin/people/player-actions";

/** Why this viewer cannot ban the player, or null. */
export function blockedReason(
	user: Pick<ReportedPlayer, "banned" | "id" | "role">,
	viewer: Viewer
): string | null {
	if (user.id === viewer.id) {
		return "This is you";
	}
	if (!canModerate({ user }, viewer)) {
		return "Their role is not below yours";
	}
	return user.banned ? "Banned already" : null;
}
