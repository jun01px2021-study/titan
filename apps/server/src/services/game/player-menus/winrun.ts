// `!winrun`: titan.tf/win-run as a menu (titantf/titan#213). Start a run, see
// its wins, losses left and next reward, and end it.
import { formatLeft } from "@hype/contracts/guilds-week";
import {
	WIN_RUN,
	WIN_RUN_LADDER,
	WIN_RUN_RULES,
	WIN_RUN_TOP,
	winRunLine,
	winRunPaidText,
	winRunPrize,
	winRunScoreText,
} from "@hype/contracts/win-run";
import type { WinRunSummary, WinRunView } from "@hype/contracts/win-run-api";
import { countWord, prizeText } from "@hype/contracts/win-run-text";

import { badRequest, notFound, tooManyRequests } from "../../../lib/http";
import { hitMongo } from "../../../lib/rate-limit";
import {
	endWinRun,
	startWinRun,
	WIN_RUN_WRITE_LIMIT,
	winRunSummary,
} from "../win-run/runs";
import type { MenuPlayer, MenuRow, MenuScreen, PlayerMenu } from "./types";

const TITLE = "Win run";
const SITE = "/win-run";
/** Pages. */
const REWARDS = "rewards";
const RULES = "rules";
/** Actions. */
const START = "start";
const END = /^end:([a-f0-9]{24})$/u;

const winsText = (wins: number) => countWord(wins, "win", "wins");

const MORE: MenuRow[] = [
	{ id: REWARDS, kind: "page", text: "Rewards" },
	{ id: RULES, kind: "page", text: "Which games count" },
];

/** The text before the player ends a run. */
function endText({ wins }: WinRunView): string {
	const now = winRunPrize(wins);
	return now
		? `You get ${prizeText(now)}.\n\nThe run is over then.`
		: "You have no win yet, so you get nothing.\n\nThe run is over then, and it counts for this week.";
}

function runScreen(run: WinRunView): MenuScreen {
	const now = winRunPrize(run.wins);
	const next = winRunPrize(run.wins + 1);
	return {
		rows: [
			{
				confirm: endText(run),
				gap: true,
				id: `end:${run.id}`,
				kind: "act",
				text: now ? "End it and get the reward" : "End the run",
				yes: "End the run",
			},
			...MORE,
		],
		site: SITE,
		text: [
			`${winRunScoreText(run)}.`,
			now ? `Reward now: ${prizeText(now)}.` : "",
			next ? `With ${winsText(run.wins + 1)}: ${prizeText(next)}.` : "",
		],
		title: TITLE,
	};
}

function startScreen({ last, week }: WinRunSummary): MenuScreen {
	const [before] = last;
	const more = formatLeft(Date.parse(week.resetsAt) - Date.now());
	return {
		rows: [
			{
				gap: true,
				id: START,
				kind: "act",
				off: week.left === 0,
				text: "Start a run",
			},
			...MORE,
		],
		site: SITE,
		text: [
			`Win rounds and MvM missions. Every win raises the reward. ${countWord(WIN_RUN.lossLimit, "loss", "losses")} or ${winsText(WIN_RUN_TOP)} end the run.`,
			week.left > 0
				? `It is free. ${countWord(week.left, "run", "runs")} left this week.`
				: `No runs left this week. New ones in ${more}.`,
			before
				? `Last run: ${winsText(before.wins)}. ${winRunPaidText(before.paid)}`
				: "",
		],
		title: TITLE,
	};
}

const rewardsScreen = (): MenuScreen => ({
	rows: WIN_RUN_LADDER.map((prize, index) => ({
		id: `${index + 1}`,
		kind: "info",
		text: `${winsText(index + 1)}: ${prizeText({ ...prize, chest: null })}`,
	})),
	site: SITE,
	text: [
		"What a run pays, once, when it ends.",
		...(winRunPrize(WIN_RUN_TOP)?.chest
			? [
					`${winsText(WIN_RUN_TOP)} also give a ${winRunPrize(WIN_RUN_TOP)?.chest} Chest.`,
				]
			: []),
	],
	title: `${TITLE} -> Rewards`,
});

const rulesScreen = (): MenuScreen => ({
	rows: [],
	site: SITE,
	text: [...WIN_RUN_RULES],
	title: `${TITLE} -> Which games count`,
});

/** The website's own limit (routes/win-run.ts), on the same count. */
async function limit(player: MenuPlayer): Promise<void> {
	const { key, max, windowMs } = WIN_RUN_WRITE_LIMIT;
	const { count } = await hitMongo(`${key}:u:${player.actor.id}`, windowMs);
	if (count > max) {
		throw tooManyRequests("Too many tries. Wait a minute, then try again.");
	}
}

export const winrunMenu: PlayerMenu = {
	async act(player, { action }) {
		const [, id] = END.exec(action) ?? [];
		if (!id && action !== START) {
			throw badRequest("That is no longer there");
		}
		await limit(player);
		if (id) {
			const { ended } = await endWinRun(player, id);
			return { message: winRunLine(ended, false), page: "" };
		}
		await startWinRun(player);
		return {
			message: "Your win run started. Games that begin from now on count.",
			page: "",
		};
	},
	async screen(player, page) {
		if (page === REWARDS) {
			return rewardsScreen();
		}
		if (page === RULES) {
			return rulesScreen();
		}
		if (page !== "") {
			throw notFound();
		}
		const summary = await winRunSummary(player);
		return summary.run ? runScreen(summary.run) : startScreen(summary);
	},
};
