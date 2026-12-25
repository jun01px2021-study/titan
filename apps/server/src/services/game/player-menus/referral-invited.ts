// "Who invited you?" of the `!invite` menu (#2090): a new player picks a player
// on their server or types a code, without the website. It records the referral
// with the website's own service, so its rules and its limit of tries hold.
import { GamePresenceModel, type mongoose } from "@hype/db";
import { PLAYER_MENU_ROWS_MAX } from "@hype/game-contract";

import { notFound, tooManyRequests } from "../../../lib/errors";
import { hitMongo } from "../../../lib/rate-limit";
import { REFERRAL_RULES } from "../../core/referral-rules";
import { claimReferral, findReferrer } from "../../core/referrals";
import { BAR, gems, pageOf, shownName } from "./referral-text";
import { fitText } from "./screen";
import type { MenuAct, MenuPlayer, MenuRow, MenuScreen } from "./types";

export const WHO_PAGE = "who";
/** What the player typed after `!invite`, or for the "Type a code" row. */
export const FIND_PAGE = "find:";
const CODE_ACTION = "code";
/** A player's row: their code follows. */
const BY_RE = /^by:(\d{1,17})$/;
/** A code alone, or an invite link with it. */
const CODE_RE =
	/^(?:(?:https?:\/\/)?(?:www\.)?titan\.tf\/(?:join\/|\?ref=))?(\d{1,17})$/i;

/** Tries an hour, as in POST /api/core/referrals/claim, in the same bucket. */
const CLAIMS_PER_HOUR = 5;

interface Present {
	name: string;
	steamId: string;
}

/** The other players on this player's server, by name. */
async function playersHere(steamId: string): Promise<Present[]> {
	const own = await GamePresenceModel.findOne(
		{ endedAt: null, steamId },
		{ serverId: 1 }
	)
		.sort({ startedAt: -1 })
		.lean<{ serverId: mongoose.Types.ObjectId } | null>();
	if (!own) {
		return [];
	}
	const rows = await GamePresenceModel.find(
		{ endedAt: null, serverId: own.serverId, steamId: { $ne: steamId } },
		{ name: 1, steamId: 1 }
	).lean<Present[]>();
	const names = new Map(rows.map((row) => [row.steamId, shownName(row.name)]));
	return [...names]
		.map(([id, name]) => ({ name, steamId: id }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

const playerRow = (code: string, name: string, text = name): MenuRow => ({
	confirm: `Did ${fitText(name, 32)} invite you to Titan? You can say this only once.`,
	id: `by:${code}`,
	kind: "act",
	text,
	yes: "Yes",
});

const CODE_ROW: MenuRow = {
	confirm: "Type the code or the invite link of your friend in chat.",
	gap: true,
	id: CODE_ACTION,
	kind: "say",
	text: "Type a code",
};

export async function whoPage(
	{ steamId }: MenuPlayer,
	search = ""
): Promise<MenuScreen> {
	const here = await playersHere(steamId);
	const wanted = search.toLowerCase();
	const found = here.filter(({ name }) => name.toLowerCase().includes(wanted));
	const none = search
		? `No player here is called "${fitText(search, 24)}".`
		: "You are the only player here. Type the code of your friend.";
	return pageOf(
		"Who invited you",
		[
			`You both get ${gems(REFERRAL_RULES.rewardGems)} when you reach ${BAR}.`,
			found.length > 0 ? "Pick the friend who told you about Titan." : none,
		],
		[
			CODE_ROW,
			...found
				.slice(0, PLAYER_MENU_ROWS_MAX - 1)
				.map((one) => playerRow(one.steamId, one.name)),
		]
	);
}

/** A typed code shows whose it is first; anything else is a name to look for. */
export async function findPage(
	player: MenuPlayer,
	typed: string
): Promise<MenuScreen> {
	const code = CODE_RE.exec(typed)?.[1];
	if (!code) {
		return await whoPage(player, typed);
	}
	const friend = await findReferrer(code);
	return friend
		? pageOf(
				"Who invited you",
				[`This is the code of ${shownName(friend.name)}.`],
				[playerRow(code, shownName(friend.name), "They invited me")]
			)
		: pageOf(
				"Who invited you",
				[`No player has the code ${code}.`],
				[CODE_ROW]
			);
}

async function claim(
	{ userId }: MenuPlayer,
	code: string
): Promise<{ message: string; page: string }> {
	const { count } = await hitMongo(
		`core.referral-claim:u:${String(userId)}`,
		60 * 60_000
	);
	if (count > CLAIMS_PER_HOUR) {
		throw tooManyRequests("Too many tries. Try again in an hour.");
	}
	const friend = await findReferrer(code);
	const { gems: reward } = await claimReferral({ code, userId });
	return {
		message: `Saved: ${shownName(friend?.name)} invited you. You both get ${gems(reward)} at ${BAR}.`,
		page: "mine",
	};
}

/** The actions of these pages; null for one that is not theirs. */
export async function actInvited(
	player: MenuPlayer,
	{ action, text }: MenuAct
): Promise<{ message: string; page: string } | null> {
	const by = BY_RE.exec(action)?.[1];
	if (by) {
		return await claim(player, by);
	}
	if (action !== CODE_ACTION) {
		return null;
	}
	const code = CODE_RE.exec(text.trim())?.[1];
	if (!code) {
		throw notFound(
			"A code has only numbers. Your friend sees it with /invite."
		);
	}
	if (!(await findReferrer(code))) {
		throw notFound("No player has this code.");
	}
	return {
		message: "Look at the name, then say yes.",
		page: FIND_PAGE + code,
	};
}
