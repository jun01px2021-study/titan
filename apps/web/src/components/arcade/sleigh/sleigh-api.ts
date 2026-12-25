/**
 * The browser's side of `/api/sleigh`: a run's start and finish, and the
 * leaderboards. Shapes are the contracts' (one place for the server and the
 * page).
 */
import type {
	SleighFinishInput,
	SleighFinishResult,
	SleighLeaderboard,
	SleighRunView,
	SleighStartInput,
} from "@hype/contracts/sleigh";

import { api } from "@/lib/api-client";

const BASE = "/api/sleigh";

/** Query key of every leaderboard; a year's own has the year after it. */
export const SLEIGH_BOARD_KEY = ["sleigh", "leaderboard"] as const;

export function startRun(input: SleighStartInput): Promise<SleighRunView> {
	return api.post<SleighRunView>(`${BASE}/runs`, input);
}

export function finishRun(
	id: string,
	body: SleighFinishInput,
	/** The attempt's key: the same one again gives the first answer back. */
	idempotencyKey: string
): Promise<SleighFinishResult> {
	return api.post<SleighFinishResult>(
		`${BASE}/runs/${encodeURIComponent(id)}/finish`,
		body,
		{ idempotencyKey }
	);
}

/** The boards of this December, or of an earlier one. */
export function fetchBoard(year: number | null): Promise<SleighLeaderboard> {
	const query = year === null ? "" : `?year=${year}`;
	return api.get<SleighLeaderboard>(`${BASE}/leaderboard${query}`);
}
