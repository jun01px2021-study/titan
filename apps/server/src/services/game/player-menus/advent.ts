// The Advent Calendar in game (titantf/titan#1954): today's door, what earlier
// doors gave and the missed ones, through the services behind /api/advent.
// The state holds no reward of a shut door except `lastDoorPlusMonths`: do not
// show that one here.
import {
	type AdventCalendarView,
	type AdventDoor,
	type AdventRewardView,
	type AdventViewer,
	adventDayParamSchema,
} from "@hype/contracts/advent";
import {
	ADVENT_PLAY_SECONDS,
	ADVENT_TOTAL_PLAY_SECONDS,
	type AdventDoorState,
	adventMinutes,
} from "@hype/contracts/advent-rules";
import { formatLeft } from "@hype/contracts/guilds-week";
import { pluralName } from "@hype/contracts/plural";
import { formatCredits } from "@hype/db/lib/wallet";

import { badRequest, notFound, tooManyRequests } from "../../../lib/errors";
import { hitMongo } from "../../../lib/rate-limit";
import { ADVENT_DEFAULT_FIRST_DATE } from "../../advent/calendar";
import { openDoor } from "../../advent/open";
import { addDays, dayStart } from "../../advent/rules";
import { type AdventViewerRef, getAdventState } from "../../advent/state";
import { rewardViewer } from "../../advent/views";
import { hoursOf } from "../players-chat/util";
import type {
	MenuAct,
	MenuPlayer,
	MenuRow,
	MenuScreen,
	PlayerMenu,
} from "./types";

const SITE = "/advent";
const TITLE = "Advent Calendar";
const PLAY_MINUTES = ADVENT_PLAY_SECONDS / 60;
const FULL_HOURS = ADVENT_TOTAL_PLAY_SECONDS / 3600;
/** Tries a minute, as in `POST /api/advent/doors/:day/open`. */
const OPEN_MAX = 20;

const DOOR_PAGE = /^d:([1-9]\d?)$/;
const OPEN_ACTION = /^open:([1-9]\d?)$/;

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "long",
	timeZone: "UTC",
});

interface View {
	calendar: AdventCalendarView;
	now: Date;
	viewer: AdventViewer;
}

const viewerOf = ({ steamId, userId }: MenuPlayer): AdventViewerRef => ({
	steamId,
	userId: String(userId),
});

const below = (name: string) => `${TITLE} -> ${name}`;

/* ---------------------------------- words ---------------------------------- */

const counted = (amount: number, one: string) =>
	`${amount} ${one}${amount === 1 ? "" : "s"}`;

/** "$10.00 credits", "15 gems", "2 Rare Chests", "1 month of Titan+". */
function partText(part: AdventRewardView): string {
	switch (part.kind) {
		case "credits":
			return `$${formatCredits(part.amount)} credits`;
		case "gems":
			return counted(part.amount, "gem");
		case "luckycoins":
			return counted(part.amount, "lucky coin");
		case "item":
			return part.quantity > 1
				? `${part.quantity} ${pluralName(part.name)}`
				: part.name;
		case "plus":
			return `${counted(part.amount, "month")} of Titan+`;
		default:
			return `${part.name} (${part.flairKind})`;
	}
}

const rewardText = (parts: readonly AdventRewardView[] | null): string =>
	(parts ?? []).map(partText).join(", ") || "nothing";

const leftTo = (to: Date, now: Date) =>
	formatLeft(to.getTime() - now.getTime());

/** A calendar begins on the same day every year. */
function startsAgain(firstDate: string, now: Date): string {
	const first = dayStart(firstDate);
	const next = new Date(first);
	next.setUTCFullYear(Math.max(first.getUTCFullYear(), now.getUTCFullYear()));
	if (next.getTime() <= now.getTime()) {
		next.setUTCFullYear(next.getUTCFullYear() + 1);
	}
	return `It starts again on ${DAY_MONTH.format(next)}, in ${leftTo(next, now)}.`;
}

/** Time until missed doors shut for good: the end of the last door's day. */
const calendarLeft = ({ calendar, now }: View) =>
	leftTo(dayStart(addDays(calendar.lastDate, 1)), now);

function firstDoorText({ calendar, now }: View): string {
	const opens = Math.max(
		Date.parse(calendar.liveAt),
		dayStart(calendar.firstDate).getTime()
	);
	return `The first door opens in ${leftTo(new Date(opens), now)}.`;
}

function todayText(door: AdventDoor, viewer: AdventViewer): string {
	if (door.state === "opened") {
		return `Door ${door.day} is open. You got ${rewardText(door.reward)}.`;
	}
	if (viewer.banned) {
		return "This account is banned and can not open doors.";
	}
	if (door.state === "ready") {
		return `Door ${door.day} is ready to open.`;
	}
	const played = adventMinutes(viewer.playedTodaySeconds);
	return `Door ${door.day} opens after ${PLAY_MINUTES} min of play today. You have ${played} min.`;
}

/* ----------------------------------- doors --------------------------------- */

const SHUT_WORDS: Partial<Record<AdventDoorState, string>> = {
	late: "missed",
	missed: "missed",
	snowed: "snowed in",
};
const isShut = (door: AdventDoor) => door.state in SHUT_WORDS;

/** Missed doors the player has the play time for right now. */
const lateReady = ({ viewer }: View): number =>
	viewer.banned ? 0 : Math.floor(viewer.latePlaySeconds / ADVENT_PLAY_SECONDS);

/** Snowed-in doors the player can dig out right now. */
const snowReady = (viewer: AdventViewer) =>
	viewer.banned ? 0 : viewer.snowAllowance;

/** What a door that is not today's uses up. */
const COST: Partial<Record<AdventDoorState, string>> = {
	late: `It uses ${PLAY_MINUTES} min of today's play. `,
	snowed: "It uses one of the days you played. ",
};

function openRow(door: AdventDoor, viewer: AdventViewer): MenuRow {
	const verb = door.state === "snowed" ? "Dig out" : "Open";
	// The rest of the reward is gone for good, and a missed door can wait.
	const less = viewer.fullRewards
		? ""
		: ` Below ${FULL_HOURS} h of play in total a door gives credits only, and you have ${hoursOf(viewer.totalPlaySeconds)} h.`;
	return {
		confirm: `${verb} door ${door.day}? ${COST[door.state] ?? ""}What is inside is yours at once.${less}`,
		id: `open:${door.day}`,
		kind: "act",
		text: `${verb} door ${door.day}`,
		yes: verb,
	};
}

/* ----------------------------------- pages --------------------------------- */

function firstText(view: View, today: AdventDoor | undefined): string[] {
	const { calendar, now, viewer } = view;
	if (calendar.phase === "keepsake") {
		return [
			`The calendar is over. ${startsAgain(calendar.firstDate, now)}`,
			`You opened ${viewer.opened} of ${calendar.doors.length} doors.`,
		];
	}
	if (calendar.phase === "upcoming" || !today) {
		return [firstDoorText(view)];
	}
	const passed = calendar.doors.filter((d) => d.date <= calendar.todayDate);
	return [
		todayText(today, viewer),
		calendar.nextDoorAt
			? `The next door opens in ${leftTo(new Date(calendar.nextDoorAt), now)}.`
			: `This is the last door. The calendar ends in ${calendarLeft(view)}.`,
		`You opened ${viewer.opened} of ${counted(passed.length, "door")} so far.`,
	];
}

function firstPage(view: View): MenuScreen {
	const { calendar, viewer } = view;
	const today = calendar.doors.find((d) => d.day === calendar.today);
	const shut = calendar.doors.filter(isShut);
	const late = shut.filter((d) => d.state === "late").length;
	const ready = Math.min(late, lateReady(view)) + snowReady(viewer);
	const rows: MenuRow[] = [];
	if (today?.state === "ready") {
		rows.push(openRow(today, viewer));
	}
	if (shut.length > 0) {
		rows.push({
			id: "missed",
			kind: "page",
			text: `Missed doors: ${shut.length}${ready > 0 ? ` (${ready} ready)` : ""}`,
		});
	}
	if (viewer.opened > 0) {
		rows.push({
			id: "doors",
			kind: "page",
			text: `What you got: ${counted(viewer.opened, "door")}`,
		});
	}
	if (calendar.phase !== "keepsake") {
		rows.push({ id: "rules", kind: "page", text: "How it works" });
	}
	return { rows, site: SITE, text: firstText(view, today), title: TITLE };
}

function missedText(view: View, shut: AdventDoor[]): string[] {
	if (shut.length === 0) {
		return ["You have no missed doors."];
	}
	if (view.calendar.phase !== "open") {
		return ["These doors stayed shut. They can not be opened any more."];
	}
	if (view.viewer.banned) {
		return ["This account is banned and can not open doors."];
	}
	const parts: string[] = [];
	if (shut.some((d) => d.state === "late")) {
		const ready = lateReady(view);
		const played = adventMinutes(view.viewer.latePlaySeconds);
		parts.push(
			`After the day's first ${PLAY_MINUTES} min, every ${PLAY_MINUTES} min more of play opens one. ${
				ready > 0
					? `You have enough for ${ready} now.`
					: `You have ${played} of ${PLAY_MINUTES} min.`
			}`
		);
	}
	if (shut.some((d) => d.state === "snowed")) {
		parts.push(
			`Snowed in: each day you play ${PLAY_MINUTES} min digs one out, the oldest first.`
		);
	}
	return [...parts, `The calendar ends in ${calendarLeft(view)}.`];
}

function missedPage(view: View): MenuScreen {
	const shut = view.calendar.doors.filter(isShut);
	const late = lateReady(view) > 0;
	return {
		rows: shut.map((door) =>
			door.snowReady || (late && door.state === "late")
				? openRow(door, view.viewer)
				: {
						id: `shut:${door.day}`,
						kind: "info",
						text: `Door ${door.day}: ${SHUT_WORDS[door.state]}`,
					}
		),
		site: SITE,
		text: missedText(view, shut),
		title: below("Missed doors"),
	};
}

/** Every door the player opened, the newest day first. */
function doorsPage({ calendar, viewer }: View): MenuScreen {
	const opened = calendar.doors.filter((d) => d.state === "opened").reverse();
	return {
		rows: opened.map((door) => ({
			id: `d:${door.day}`,
			kind: "page",
			text: `Door ${door.day}: ${rewardText(door.reward)}`,
		})),
		site: SITE,
		text: [
			opened.length === 0 ? "You have not opened a door yet." : "",
			viewer.keepsake ? `Keepsake: ${rewardText(viewer.keepsake)}` : "",
		],
		title: below("What you got"),
	};
}

function doorPage({ calendar }: View, day: number): MenuScreen {
	const door = calendar.doors.find((d) => d.day === day);
	if (door?.state !== "opened") {
		throw notFound();
	}
	return {
		rows: [],
		site: SITE,
		text: [
			door.flavour ?? "",
			`You got:\n${(door.reward ?? []).map(partText).join("\n")}`,
			door.reduced
				? `You had under ${FULL_HOURS} h of play in total, so it gave credits only.`
				: "",
		],
		title: below(`Door ${day}`),
	};
}

const rulesPage = ({ calendar }: View): MenuScreen => ({
	rows: [],
	site: SITE,
	text: [
		`Every day has its own door. Play ${PLAY_MINUTES} min on our servers that day to open it. Time away from the keyboard counts too.`,
		`Missed one? After the day's first ${PLAY_MINUTES} min, every ${PLAY_MINUTES} min more opens one, until the calendar ends.`,
		`Below ${FULL_HOURS} h of play in total, a door gives credits only.`,
		calendar.streakKeepsake
			? "Miss no day from your first door to the last, and you get a keepsake."
			: "",
	],
	title: below("How it works"),
});

const PAGES = new Map<string, (view: View) => MenuScreen>([
	["", firstPage],
	["doors", doorsPage],
	["missed", missedPage],
	["rules", rulesPage],
]);

/** `now` is for tests: the clock of the advent services. */
export async function adventScreen(
	player: MenuPlayer,
	page: string,
	now = new Date()
): Promise<MenuScreen> {
	const { calendar, viewer } = await getAdventState(viewerOf(player), now);
	if (!(calendar && viewer)) {
		if (page !== "") {
			throw notFound();
		}
		return {
			rows: [],
			site: SITE,
			text: [
				`There are no doors right now. ${startsAgain(ADVENT_DEFAULT_FIRST_DATE, now)}`,
			],
			title: TITLE,
		};
	}
	const view: View = { calendar, now, viewer };
	const day = DOOR_PAGE.exec(page)?.[1];
	if (day) {
		return doorPage(view, Number(day));
	}
	const build = PAGES.get(page);
	if (!build) {
		throw notFound();
	}
	return build(view);
}

/** Opens a door. The service decides if it may open, and pays it once. */
export async function adventAct(
	player: MenuPlayer,
	{ action }: Pick<MenuAct, "action">,
	now = new Date()
): Promise<{ message: string }> {
	const asked = adventDayParamSchema.safeParse({
		day: OPEN_ACTION.exec(action)?.[1],
	});
	if (!asked.success) {
		throw badRequest("That door is not on the calendar");
	}
	const viewer = viewerOf(player);
	// The same bucket as that route: the two do not add up.
	const { count } = await hitMongo(`advent.open:u:${viewer.userId}`, 60_000);
	if (count > OPEN_MAX) {
		throw tooManyRequests("Too many tries. Please wait a minute.");
	}
	const { day } = asked.data;
	const { alreadyOpened, claim, keepsake } = await openDoor(viewer, day, now);
	const view = await rewardViewer([claim.paid, keepsake?.paid ?? []]);
	const got = rewardText(view(claim.paid));
	if (alreadyOpened) {
		return { message: `Door ${day} was open already. It gave you ${got}.` };
	}
	const extra = keepsake
		? ` You missed no day, so you also got ${rewardText(view(keepsake.paid))}.`
		: "";
	return { message: `Door ${day} is open. You got ${got}.${extra}` };
}

export const adventMenu: PlayerMenu = {
	act: (player, input) => adventAct(player, input),
	screen: (player, page) => adventScreen(player, page),
};
