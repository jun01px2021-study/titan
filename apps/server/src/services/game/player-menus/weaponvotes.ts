// `!weaponvotes`: the weapon changes players suggested that are open to votes,
// as on /workshop/balance (titantf/titan#1706). The vote is the website's own;
// suggesting, editing and comments stay there.
import { diffText } from "@hype/contracts/balance/changes";
import {
	BALANCE_LISTS,
	isBanList,
	isTextList,
	lineText,
} from "@hype/contracts/balance/lists";
import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTES_MIN,
	type BalanceSuggestion,
	type BalanceSuggestionStatus,
	suggestedChanges,
	votePasses,
} from "@hype/contracts/balance/suggestions";
import { formatLeft } from "@hype/contracts/guilds-week";
import type { VoteValue } from "@hype/contracts/workshop-social";
import { BalanceSuggestionModel, BalanceVoteModel } from "@hype/db";
import { PLAYER_MENU_ROWS_MAX } from "@hype/game-contract";

import { notFound } from "../../../lib/errors";
import { diffLine } from "../../balance/news";
import {
	noSuggestion,
	type SuggestionDoc,
	suggestionDetail,
	voteOnSuggestion,
	weaponName,
} from "../../balance/suggestions";
import type { ObjectId } from "../core/types";
import type { MenuPlayer, MenuRow, MenuScreen, PlayerMenu } from "./types";

const TITLE = "Weapon votes";
const PATH = "/workshop/balance";
/** One row is left for "Suggest a change". */
const OPEN_MAX = PLAYER_MENU_ROWS_MAX - 1;
/** Bytes of text that fit above the vote rows, and on a reading page. */
const VOTE_TEXT_BYTES = 315;
const READ_TEXT_BYTES = 370;

const IDEA_PAGE = /^i:([a-f0-9]{24})$/u;
const READ_PAGE = /^t:([a-f0-9]{24}):(\d{1,2})$/u;
const VOTE_ACTION = /^(against|clear|for):([a-f0-9]{24})$/u;
const SPACES = /\s+/gu;

const VALUES: Readonly<Record<string, VoteValue>> = {
	against: -1,
	clear: 0,
	for: 1,
};
const MINE: Record<VoteValue, string> = {
	"-1": "You voted against it.",
	0: "",
	1: "You voted for it.",
};
const DONE: Record<VoteValue, string> = {
	"-1": "You voted against it",
	0: "You took your vote back",
	1: "You voted for it",
};
/** `open` here: its time is over, and the job that counts it comes next. */
const OVER: Record<BalanceSuggestionStatus, string> = {
	accepted: "The vote is over. Staff accepted it.",
	declined: "The vote is over. Staff said no to it.",
	failed: "The vote is over. It did not pass.",
	open: "The vote is over.",
	passed: "The vote is over. It passed, and staff decide next.",
	withdrawn: "Its creator took it back.",
};

const bytes = (text: string) => Buffer.byteLength(text);
const counted = (count: number, noun: string) =>
	`${count} ${noun}${count === 1 ? "" : "s"}`;
const ideaPage = (id: string) => `i:${id}`;

/* ----------------------------------- list ---------------------------------- */

type OpenDoc = Pick<
	SuggestionDoc,
	"_id" | "after" | "before" | "list" | "userId" | "weaponId"
>;

/** What the player has to do with it already: "" is one to vote on. */
function markOf(doc: OpenDoc, up: boolean | undefined, player: MenuPlayer) {
	if (String(doc.userId) === String(player.userId)) {
		return "Yours: ";
	}
	if (up === undefined) {
		return "";
	}
	return up ? "For: " : "Against: ";
}

/** "Bat, x1000 MvM"; only one list has subtitles, so their name says enough. */
const labelOf = (doc: OpenDoc): string =>
	isTextList(doc.list)
		? weaponName(doc)
		: `${weaponName(doc)}, ${BALANCE_LISTS[doc.list].label}`;

/** The open ones: first what the player can still vote on, then newest first. */
async function openIdeas(player: MenuPlayer) {
	const docs = await BalanceSuggestionModel.find({
		closesAt: { $gt: new Date() },
		status: "open",
	})
		.sort({ closesAt: -1, _id: -1 })
		.limit(OPEN_MAX)
		.select("after before list userId weaponId")
		.lean<OpenDoc[]>();
	const votes = await BalanceVoteModel.find({
		suggestionId: { $in: docs.map((doc) => doc._id) },
		userId: player.userId,
	})
		.select("suggestionId up")
		.lean<{ suggestionId: ObjectId; up: boolean }[]>();
	const mine = new Map(votes.map((v) => [String(v.suggestionId), v.up]));
	const same = new Map<string, number>();
	for (const doc of docs) {
		const label = labelOf(doc);
		same.set(label, (same.get(label) ?? 0) + 1);
	}
	const ideas = docs.map((doc) => {
		const id = String(doc._id);
		const label = labelOf(doc);
		return {
			id,
			// Two for the same weapon: only what they change tells them apart.
			label:
				same.get(label) === 1
					? label
					: diffLine({
							after: doc.after,
							before: doc.before,
							id: doc.weaponId,
							name: weaponName(doc),
						}),
			mark: markOf(doc, mine.get(id), player),
		};
	});
	return [
		...ideas.filter(({ mark }) => mark === ""),
		...ideas.filter(({ mark }) => mark !== ""),
	];
}

function leftText(open: number, left: number): string {
	if (open === 0) {
		return "No suggestion is open to votes right now.";
	}
	return left === 0
		? "You have no suggestion left to vote on."
		: `${counted(left, "suggestion")} to vote on.`;
}

async function listScreen(player: MenuPlayer): Promise<MenuScreen> {
	const ideas = await openIdeas(player);
	const left = ideas.filter(({ mark }) => mark === "").length;
	return {
		rows: [
			...ideas.map(
				({ id, label, mark }, i): MenuRow => ({
					gap: i === ideas.length - 1,
					id: ideaPage(id),
					kind: "page",
					text: `${mark}${label}`,
				})
			),
			{ id: `${PATH}/new`, kind: "site", text: "Suggest a change" },
		],
		site: PATH,
		text: [
			leftText(ideas.length, left),
			`One passes with ${BALANCE_VOTES_MIN} votes or more and ${BALANCE_PASS_SHARE}% of them for it. Then staff decide.`,
		],
		title: TITLE,
	};
}

/* -------------------------------- suggestion ------------------------------- */

/** How the vote stands, in the words of the website. */
function standing(upvotes: number, downvotes: number): string {
	const votes = upvotes + downvotes;
	if (votes < BALANCE_VOTES_MIN) {
		return `${counted(BALANCE_VOTES_MIN - votes, "more vote")} needed, and ${BALANCE_PASS_SHARE}% for it.`;
	}
	// Rounded down: 59.9% does not pass.
	const share = Math.floor((upvotes * 100) / votes);
	return votePasses(upvotes, downvotes)
		? `Passing now with ${share}% for it.`
		: `Not passing now: ${share}% for it, ${BALANCE_PASS_SHARE}% needed.`;
}

function changesText({ after, before, list }: BalanceSuggestion): string {
	if (isTextList(list)) {
		return [`Now: ${lineText(before)}`, `New: ${lineText(after)}`]
			.map((line) => line.replaceAll(SPACES, " "))
			.join("\n");
	}
	const changes = suggestedChanges(before, after).map(diffText);
	return isBanList(list)
		? `It would be ${changes.join(", ")}.`
		: changes.join("\n");
}

/** What it changes and why: too long for the page with the vote at times. */
function storyOf(idea: BalanceSuggestion): string[] {
	const { author, note, reason } = idea;
	return [
		changesText(idea),
		reason && `${author.name}: ${reason.replaceAll(SPACES, " ")}`,
		note && `Staff: ${note.replaceAll(SPACES, " ")}`,
	].filter(Boolean);
}

/** The text in parts that fit a page, cut between words. */
function readingPages(text: string): string[] {
	const pages: string[] = [];
	let page = "";
	for (const word of text.split(" ")) {
		const next = page ? `${page} ${word}` : word;
		if (page && bytes(next) > READ_TEXT_BYTES) {
			pages.push(page);
			page = word;
		} else {
			page = next;
		}
	}
	return [...pages, page];
}

/** What the player can do with their vote. */
function voteRows(id: string, mine: VoteValue): MenuRow[] {
	const rows: (MenuRow & { value: VoteValue })[] = [
		{ id: `for:${id}`, kind: "act", text: "Vote for it", value: 1 },
		{ id: `against:${id}`, kind: "act", text: "Vote against it", value: -1 },
		{ id: `clear:${id}`, kind: "act", text: "Take your vote back", value: 0 },
	];
	return rows
		.filter(({ value }) => value !== mine)
		.map(({ id: action, kind, text }) => ({ id: action, kind, text }));
}

async function ideaScreen(player: MenuPlayer, id: string): Promise<MenuScreen> {
	const idea = await suggestionDetail(id, player.actor);
	const { author, closesAt, downvotes, list, myVote, status, upvotes } = idea;
	const left = Date.parse(closesAt) - Date.now();
	const open = status === "open" && left > 0;
	const own = author.id === player.actor.id;
	const place = `For the ${BALANCE_LISTS[list].where}.`;
	const head = [
		open ? `${place} Ends in ${formatLeft(left)}.` : place,
		[
			`${upvotes} for, ${downvotes} against.`,
			open ? standing(upvotes, downvotes) : OVER[status],
			own ? "It is yours, so you can not vote on it." : MINE[myVote],
		]
			.filter(Boolean)
			.join(" "),
	];
	const story = storyOf(idea);
	const long = bytes([...head, ...story].join("\n\n")) > VOTE_TEXT_BYTES;
	return {
		rows: [
			...(open && !own ? voteRows(id, myVote) : []),
			...(long
				? [{ id: `t:${id}:0`, kind: "page", text: "Read all of it" } as const]
				: []),
		],
		site: `${PATH}/${id}`,
		text: [...head, ...story],
		title: `${TITLE} -> ${idea.weapon.name}`,
	};
}

async function readScreen(
	player: MenuPlayer,
	id: string,
	part: number
): Promise<MenuScreen> {
	const idea = await suggestionDetail(id, player.actor);
	const pages = readingPages(storyOf(idea).join("\n\n"));
	const text = pages[part];
	// Its creator can make it shorter while somebody reads it.
	if (text === undefined) {
		throw notFound();
	}
	return {
		rows:
			part + 1 < pages.length
				? [{ id: `t:${id}:${part + 1}`, kind: "page", text: "Read on" }]
				: [],
		site: `${PATH}/${id}`,
		text: [text],
		title: `${TITLE} -> ${idea.weapon.name}`,
	};
}

export const weaponvotesMenu: PlayerMenu = {
	async act({ actor }, { action }) {
		const [, verb = "", id = ""] = VOTE_ACTION.exec(action) ?? [];
		const value = VALUES[verb];
		if (value === undefined) {
			throw noSuggestion();
		}
		const { downvotes, upvotes } = await voteOnSuggestion(actor, id, value);
		return {
			message: `${DONE[value]}. Now ${upvotes} for, ${downvotes} against.`,
			page: ideaPage(id),
		};
	},
	async screen(player, page) {
		if (page === "") {
			return await listScreen(player);
		}
		const [, idea] = IDEA_PAGE.exec(page) ?? [];
		if (idea) {
			return await ideaScreen(player, idea);
		}
		const [, read, part] = READ_PAGE.exec(page) ?? [];
		if (read) {
			return await readScreen(player, read, Number(part));
		}
		throw notFound();
	},
};
