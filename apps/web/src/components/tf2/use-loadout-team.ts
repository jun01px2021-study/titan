"use client";

// The team a loadout is shown on, RED or BLU, on every page that draws one.
// The last pick stays on this device; a link that names a team goes first.

import { isTeamId, type TeamId } from "@hype/tf-stage";
import { useState } from "react";

import { useStoredValue } from "@/hooks/use-stored-value";

const KEY = "titan:loadout-team";

export function useLoadoutTeam(
	/** The team of the opened link. */
	asked?: TeamId
): [TeamId, (team: TeamId) => void] {
	const [stored, store] = useStoredValue(KEY);
	const [picked, setPicked] = useState<TeamId | undefined>(asked);
	const team = picked ?? (stored && isTeamId(stored) ? stored : "red");
	return [
		team,
		(next) => {
			setPicked(next);
			store(next);
		},
	];
}
