// One active challenge of a player, as ./challenges.ts reads it for the
// snapshot and the counters: their row, the challenge and its set.
import type { mongoose } from "@hype/db";

import type { WithObjectives } from "./challenge-objectives";

type Id = mongoose.Types.ObjectId;

export interface ActiveRow {
	challenge: WithObjectives & {
		_id: Id;
		description?: string | null;
		filter?: unknown;
		lawModuleId?: Id | null;
		map?: string | null;
		name: string;
		parameters?: string | null;
		points: number;
		/** Names the goal of a pack the server made: "mode/dodgeball/deflect". */
		stepKey?: string | null;
		unlockAt?: Date | null;
	};
	row: {
		_id: Id;
		/** Points per objective of a challenge with several (#248). */
		objectiveProgress?: number[] | null;
		pinned: boolean;
		progress: number;
		setId: Id;
	};
	set: {
		_id: Id;
		categoryId: Id;
		code?: string | null;
		enabled: boolean;
		eventId?: Id | null;
		expiresAt?: Date | null;
		name: string;
		tournamentId?: Id | null;
		unlockAt?: Date | null;
	};
}
