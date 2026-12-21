// Helpers shared by the stats route files (../stats.ts and ./time-and-wealth.ts).
import type { Context } from "hono";

import { type AppEnv, cacheFor } from "../../lib/http";
import { withContributorMarks } from "../../services/core/player-marks";
import { withFactionTags } from "../../services/factions/tags";
import { withGuildTags } from "../../services/guilds/tags";

/** Browser/CDN cache of public aggregates: 60 s fresh, 5 min stale-while-revalidate. */
export const publicCache = (c: Context<AppEnv>) =>
	cacheFor(c, 60, { staleWhileRevalidate: 300 });

/**
 * Guild and faction tag chips and the Contributor mark next to names (#766;
 * one lookup each per board).
 */
export const withNameTags = async <
	T extends Parameters<typeof withGuildTags>[0][number] &
		Parameters<typeof withFactionTags>[0][number] &
		Parameters<typeof withContributorMarks>[0][number],
>(
	rows: T[]
): Promise<T[]> => {
	const [tagged] = await Promise.all([
		withGuildTags(rows).then(withFactionTags),
		withContributorMarks(rows),
	]);
	return tagged;
};

/** Boards that take a query: a bad value is a 400. */
export const SCOPE_ERRORS = [{ code: "VALIDATION_ERROR", status: 400 }];
