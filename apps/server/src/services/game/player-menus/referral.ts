// The `!referral` menu: the website's /referrals page (titantf/titan#1954).
// A code only records who invited whom; both sides are paid later, once, by
// services/core/referral-rewards.ts, from its job or from "Collect" here.
import type {
	ReferralItem,
	ReferralProgress,
	ReferralsOverview,
} from "@hype/contracts/referrals";
import { boostTimeLeft } from "@hype/contracts/welcome-boost-time";
import { ProfileModel } from "@hype/db";
import { PLAYER_MENU_ROWS_MAX } from "@hype/game-contract";

import { notFound, tooManyRequests } from "../../../lib/errors";
import { hitMongo } from "../../../lib/rate-limit";
import {
	checkReferralsOf,
	referralsOverview,
} from "../../core/referral-rewards";
import { REFERRAL_RULES } from "../../core/referral-rules";
import { referralCodeOf } from "../../core/referrals";
import { hoursOf, stripGameMarkup } from "../players-chat/util";
import { fitText, MENU_WIDTH } from "./screen";
import type { MenuPlayer, MenuRow, MenuScreen, PlayerMenu } from "./types";

/** Page of one player who joined. */
const ITEM = "r:";
const gems = (amount: number) => `${amount.toLocaleString("en-US")} gems`;
const BAR = `level ${REFERRAL_RULES.minLevel} and ${hoursOf(REFERRAL_RULES.minPlaySeconds)} h of play`;

/** Looks a minute, as in POST /api/core/referral/check, in the same bucket. */
const CHECKS_PER_MINUTE = 10;

async function load({ userId }: MenuPlayer) {
	const profile = await ProfileModel.findOne({ userId })
		.select("steamId")
		.lean<{ steamId: string } | null>();
	if (!profile) {
		throw notFound();
	}
	return await referralsOverview({
		code: referralCodeOf(profile),
		steamId: profile.steamId,
	});
}

const shownName = (name: string | null | undefined) =>
	stripGameMarkup(name ?? "") || "A player";

const nameOf = ({ user }: Pick<ReferralItem, "user">) =>
	user ? shownName(user.name) : "A player who left";

const reached = (progress: ReferralProgress | null) =>
	progress !== null &&
	progress.level >= progress.minLevel &&
	progress.playSeconds >= progress.minPlaySeconds;

const levelOf = ({ level, minLevel }: ReferralProgress) =>
	Math.min(level, minLevel);
const playedOf = ({ minPlaySeconds, playSeconds }: ReferralProgress) =>
	hoursOf(Math.min(playSeconds, minPlaySeconds));

const progressText = (progress: ReferralProgress) =>
	`level ${levelOf(progress)} of ${progress.minLevel}, ${playedOf(progress)} of ${hoursOf(progress.minPlaySeconds)} h played`;

/** Both halves of the bar count the same. */
const shareDone = (progress: ReferralProgress) =>
	levelOf(progress) / progress.minLevel +
	Math.min(progress.playSeconds, progress.minPlaySeconds) /
		progress.minPlaySeconds;

/** Rewards the player can still get now, under both caps. */
const rewardsLeft = ({ rules, totals }: ReferralsOverview) =>
	Math.max(
		0,
		Math.min(
			rules.maxPaidPer30Days - totals.paidLast30Days,
			rules.maxPaidTotal - totals.paid
		)
	);

/** Rewards that wait only for the next look of the job. */
function readyCount(view: ReferralsOverview): number {
	const friends = view.items.filter(({ progress }) => reached(progress)).length;
	const own = reached(view.invitedBy?.progress ?? null) ? 1 : 0;
	return Math.min(friends, rewardsLeft(view)) + own;
}

/* ---------------------------------- pages ---------------------------------- */

const pageOf = (
	name: string,
	text: string[],
	rows: MenuRow[] = []
): MenuScreen => ({
	rows,
	site: "/referrals",
	text,
	title: name ? `Referrals -> ${name}` : "Referrals",
});

const joinedCount = ({ totals }: ReferralsOverview) =>
	totals.paid + totals.waiting + totals.notCounted;

function earnedText(view: ReferralsOverview): string {
	const { gemsEarned, paid, waiting } = view.totals;
	const joined = joinedCount(view);
	return joined === 0
		? "Nobody has joined with it yet."
		: `${joined} joined: ${paid} paid, ${waiting} waiting.\nEarned: ${gems(gemsEarned)}`;
}

function nextText(view: ReferralsOverview): string {
	const { items, rules, totals } = view;
	if (totals.paid >= rules.maxPaidTotal) {
		return `You got all ${rules.maxPaidTotal} rewards an account can get.`;
	}
	if (rewardsLeft(view) === 0) {
		return `You got all ${rules.maxPaidPer30Days} rewards of these 30 days. A friend who gets there now does not count.`;
	}
	const [next] = items
		.flatMap(({ progress, user }) => (progress ? [{ progress, user }] : []))
		.sort((a, b) => shareDone(b.progress) - shareDone(a.progress));
	return next
		? `Next: ${fitText(nameOf(next), 20)}, ${progressText(next.progress)}.`
		: `A new player who uses it gets ${gems(rules.rewardGems)} at ${BAR}, and so do you.`;
}

function firstPage(view: ReferralsOverview): MenuScreen {
	const rows: MenuRow[] = [];
	const ready = readyCount(view);
	const joined = joinedCount(view);
	if (ready > 0) {
		rows.push({
			confirm:
				"You and the other player both get your gems now. It also happens by itself within a few minutes.",
			gap: true,
			id: "collect",
			kind: "act",
			text: ready === 1 ? "Collect your reward" : `Collect ${ready} rewards`,
			yes: "Collect",
		});
	}
	if (joined > 0) {
		rows.push({ id: "joined", kind: "page", text: `Who joined (${joined})` });
	}
	if (view.invitedBy) {
		rows.push({ id: "mine", kind: "page", text: "Your reward for joining" });
	}
	rows.push({ id: "how", kind: "page", text: "How it works" });
	const code = `Your code: ${view.code}\ntitan.tf/?ref=${view.code}`;
	return pageOf("", [code, earnedText(view), nextText(view)], rows);
}

function shortState({ progress, state }: ReferralItem): string {
	if (state !== "waiting") {
		return state === "paid" ? "paid" : "not counted";
	}
	return progress
		? `level ${levelOf(progress)}/${progress.minLevel}, ${playedOf(progress)}/${hoursOf(progress.minPlaySeconds)} h`
		: "waiting";
}

function joinedPage(view: ReferralsOverview): MenuScreen {
	const joined = joinedCount(view);
	const shown = view.items.slice(0, PLAYER_MENU_ROWS_MAX);
	const rows = shown.map((item): MenuRow => {
		const state = `: ${shortState(item)}`;
		const name = fitText(nameOf(item), MENU_WIDTH - state.length);
		return { id: ITEM + item.id, kind: "page", text: name + state };
	});
	const text =
		joined > rows.length ? `The newest ${rows.length} of ${joined}.` : "";
	return pageOf("Who joined", [text], rows);
}

function stateText(item: ReferralItem, who: "they" | "you"): string[] {
	const { deadline, note, progress, rewardGems, state } = item;
	if (state === "paid") {
		return [`Paid: ${gems(rewardGems)} for each of you.`];
	}
	if (state === "capped" && who === "you") {
		// The website's note speaks to the player who invited.
		return ["Not counted: the player who invited you was over the limit."];
	}
	if (!progress) {
		return [note ?? "Not counted."];
	}
	const now = `Now: ${progressText(progress)}.`;
	if (reached(progress)) {
		return [
			now,
			"The gems come by themselves in a few minutes, unless a limit or a ban stops them.",
		];
	}
	const left = boostTimeLeft(deadline ?? "", Date.now());
	return [
		now,
		left
			? `It counts if ${who} reach ${BAR} in the next ${left}.`
			: "The time for it is over.",
	];
}

function itemPage({ items }: ReferralsOverview, id: string): MenuScreen {
	const item = items.find((one) => one.id === id);
	if (!item) {
		throw notFound();
	}
	return pageOf(nameOf(item), stateText(item, "they"));
}

function minePage({ invitedBy }: ReferralsOverview): MenuScreen {
	if (!invitedBy) {
		throw notFound();
	}
	const by = `Invited by: ${nameOf(invitedBy)}`;
	return pageOf("Your reward", [by, ...stateText(invitedBy, "you")]);
}

function howPage(view: ReferralsOverview): MenuScreen {
	const { rules } = view;
	return pageOf("How it works", [
		"A friend who is new here opens your link before they first sign in.",
		`You both get ${gems(rules.rewardGems)} when they reach ${BAR} within ${rules.qualifyDays} days. Idle time does not count.`,
		`At most ${rules.maxPaidPer30Days} rewards in 30 days (${rewardsLeft(view)} left) and ${rules.maxPaidTotal} in total.`,
		"Inviting your own second account gets both banned.",
	]);
}

async function collect(player: MenuPlayer) {
	const { count } = await hitMongo(
		`core.referral-check:u:${String(player.userId)}`,
		60_000
	);
	if (count > CHECKS_PER_MINUTE) {
		throw tooManyRequests("Too many tries. Try again in a minute.");
	}
	const { closed, paid } = await checkReferralsOf(player.steamId);
	const said = [
		paid > 0 ? `Collected: ${paid}. The gems are in your wallet.` : "",
		closed > 0 ? `Not counted: ${closed}. Its page here says why.` : "",
	].filter(Boolean);
	const message = said.join(" ") || "There is nothing to collect right now.";
	return { message, page: "" };
}

export const referralMenu: PlayerMenu = {
	act: async (player, { action }) => {
		if (action !== "collect") {
			throw notFound();
		}
		return await collect(player);
	},
	screen: async (player, page) => {
		const view = await load(player);
		if (page.startsWith(ITEM)) {
			return itemPage(view, page.slice(ITEM.length));
		}
		switch (page) {
			case "":
				return firstPage(view);
			case "how":
				return howPage(view);
			case "joined":
				return joinedPage(view);
			case "mine":
				return minePage(view);
			default:
				throw notFound();
		}
	},
};
