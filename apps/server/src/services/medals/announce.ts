// The news of new medals (#769): one notification to the player and one entry
// in the activity feed, written in the transaction that hands the medals out
// (./items.ts). The unique grant row lets a medal through once, so its news
// goes out once too, and a grant that fails tells nobody.
//
// Medals of one sync are told together: a season end gives several at once.
import { type MedalItemDef, medalItemDef } from "@hype/contracts/medal-items";
import { type mongoose, ProfileModel } from "@hype/db";

import { notify } from "../core/notifications";
import { shareThings } from "../social/moment-events-site";
import { someOf } from "../social/moment-words";

export interface NewMedal {
	itemId: mongoose.Types.ObjectId;
	/** The medal id. */
	medal: string;
	serial: number | null;
}

const RANK_PREFIX = "season-rank-";
const SEASON_TOPS: ReadonlySet<string> = new Set([
	"season-end-top10",
	"season-end-top100",
]);

/**
 * A medal's name on its own, away from its family in the collection: a season
 * gives two medals called "Top 10", one for the badge and one for the place.
 */
export function announcedName({
	id,
	name,
}: Pick<MedalItemDef, "id" | "name">): string {
	if (id.startsWith(RANK_PREFIX)) {
		const metal = id.slice(RANK_PREFIX.length);
		return `${metal.charAt(0).toUpperCase()}${metal.slice(1)} ${name}`;
	}
	return SEASON_TOPS.has(id) ? `Season ${name}` : name;
}

/** The words and the link of the notification about these medals. */
export function medalNews(medals: readonly { id: string; name: string }[]): {
	href: string;
	message: string;
	title: string;
} {
	const [first] = medals;
	const names = someOf(medals.map(({ name }) => name));
	return medals.length === 1 && first
		? {
				href: `/inventory/medals?medal=${encodeURIComponent(first.id)}`,
				message: `You earned the medal ${names}.`,
				title: "New medal",
			}
		: {
				href: "/inventory/medals",
				message: `You earned ${medals.length} medals: ${names}.`,
				title: "New medals",
			};
}

/** A player who hides their contributor level gets no post that shows it. */
async function withoutHidden(
	userId: mongoose.Types.ObjectId,
	medals: readonly (NewMedal & { def: MedalItemDef })[],
	session: mongoose.ClientSession
) {
	if (!medals.some(({ def }) => def.family === "contributor")) {
		return medals;
	}
	const hides = await ProfileModel.exists({
		"settings.hideContributorLevel": true,
		userId,
	}).session(session);
	return hides
		? medals.filter(({ def }) => def.family !== "contributor")
		: medals;
}

/** Tell `userId` and the activity feed about medals handed out just now. */
export async function announceMedals(
	userId: mongoose.Types.ObjectId,
	given: readonly NewMedal[],
	session: mongoose.ClientSession
): Promise<void> {
	const medals = given.flatMap((medal) => {
		const def = medalItemDef(medal.medal);
		return def ? [{ ...medal, def }] : [];
	});
	if (medals.length === 0) {
		return;
	}
	const named = medals.map(({ def }) => ({
		id: def.id,
		name: announcedName(def),
	}));
	await notify(
		{
			category: "activity",
			...medalNews(named),
			payload: { medals: named.map(({ id }) => id) },
			recipientId: userId,
			type: "medal.earned",
		},
		session
	);
	const shown = await withoutHidden(userId, medals, session);
	await shareThings(
		"medal_earned",
		userId,
		shown.map(({ def, itemId, serial }) => ({
			id: def.id,
			itemId: String(itemId),
			name: announcedName(def),
			...(serial && { serial }),
		})),
		{ session }
	);
}
