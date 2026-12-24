/**
 * The browser's side of `/api/farm/defence`: a run's start and finish, and the
 * leaderboard. Shapes are the contracts' (one place for the server and the
 * page).
 */
import type {
	DefenceFinishInput,
	DefenceFinishResult,
	DefenceLeaderboard,
	DefenceRunView,
	DefenceStartInput,
} from "@hype/contracts/farm-defence";

import { api } from "@/lib/api-client";

const BASE = "/api/farm/defence";

/** Query key of the leaderboard (the board and the day's goals read it). */
export const DEFENCE_BOARD_KEY = ["farm", "defence", "leaderboard"] as const;

export function startRun(input: DefenceStartInput): Promise<DefenceRunView> {
	return api.post<DefenceRunView>(`${BASE}/runs`, input);
}

export function finishRun(
	id: string,
	body: DefenceFinishInput,
	/** The attempt's key: the same one again gives the first answer back. */
	idempotencyKey: string
): Promise<DefenceFinishResult> {
	return api.post<DefenceFinishResult>(
		`${BASE}/runs/${encodeURIComponent(id)}/finish`,
		body,
		{ idempotencyKey }
	);
}

export function fetchBoard(): Promise<DefenceLeaderboard> {
	return api.get<DefenceLeaderboard>(`${BASE}/leaderboard`);
}
