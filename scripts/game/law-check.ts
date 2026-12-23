// Does a contract's rule fit its text and its game mode (titantf/titan#1747)?
// One check for every kind of contract: contract-fit.test.ts runs it over every
// pool in the code (contract-pools.ts), so a new contract that can't be done, or
// that counts something else than it says, fails CI. What a rule leaves out is
// not always a mistake: who is in the round (titan-law, law/round.inc) and
// whether bots count (packages/contracts/src/law-bots.ts) are defaults.
import {
	GAME_MODE_OBJECTIVES,
	GAME_MODES,
	type GameMode,
	gameModeTracks,
} from "../../packages/contracts/src/game-modes";
import { alone, sent } from "./sent-law-codes";

type Rules = readonly string[] | undefined;
interface MapName {
	pattern: string;
	wave?: number;
}

/** What this reads of a Titan Law filter. */
export interface CheckedLaw {
	gamemodes?: { any?: string[]; none?: string[] };
	maps?: { any?: MapName[]; none?: MapName[] };
	placement?: { alive: number };
	self?: { classes?: readonly string[]; teams?: readonly string[] };
	target?: { giant?: boolean; kind?: "robot" | "human"; sameTeam?: boolean };
}

export interface CheckedTask {
	filter: CheckedLaw;
	/** The law module code: "kill", "win_wave". */
	module: string;
	/** All its words, as the player reads them. */
	text: string;
}

/** A task on hold: nobody can do it, so nothing in it can be wrong. */
const ON_HOLD = "paused";
/** The other side of a round where RED plays (`redRound`), as a text says it. */
const OTHER_SIDE =
	/\b(?:activator|blu|blue|boss|death|hale|hidden|machines?|merc boss|prox(?:y|ies)|robots?|slender ?man|the hidden)\b/iu;
const ROBOTS = /\b(?:robots?|giants?|machines|sentry busters?)\b/iu;
const TOP = /\btop (?<count>\d+)\b/iu;
const WAVE = /\bwave (?<wave>\d+)\b/iu;
const MAP_FILE =
	/\b(?:arena|cp|ctf|koth|mvm|pass|pd|pl|plr|sd|tc|tr|zi)_[a-z0-9_]+/giu;
const AS_CLASS =
	/\b(?:as|playing) (?:an? )?(?<name>scout|soldier|pyro|demoman|heavy|engineer|medic|sniper|spy)\b/giu;

/** How texts name a mode, where its own name is not the only one. */
const MODE_WORDS: Readonly<Record<string, RegExp>> = {
	freakfortress: /\bfreak fortress\b/iu,
	mvm: /\b(?:mvm|mann vs\.? machine)\b/iu,
	"official-vsh": /(?<!from )\bsaxton hale\b/iu,
	"slender-fortress": /\bslender\b/iu,
	"the-hidden": /\bThe Hidden\b/u,
};
/** Codes that only one class can do: the rule needs no class. */
const CLASS_CODES: Readonly<Record<string, string>> = {
	deploy_banner: "soldier",
	deploy_ubercharge: "medic",
};
/** Codes whose other player is a teammate: a rule on an enemy never counts. */
const HELPS_TEAMMATE = new Set(["extinguish", "heal", "teleport"]);
/** "On the MvM servers and visits the normal ones": the mode is no limit. */
const EVERYWHERE = /\bnormal (?:ones|servers)\b/iu;
/** A code that happens in so few modes says where by itself: "sf_escape". */
const FEW_MODES = 4;
/** Modes whose name is also a plain word or the name of an event. */
const PLAIN_WORDS = new Set([
	"boss-fight",
	"halloween",
	"hangout",
	"jump",
	"minigames",
	"slide",
	"winter",
]);

const escaped = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
const NAMED_MODES = GAME_MODES.filter((m) => !PLAIN_WORDS.has(m.id)).map(
	(mode) => {
		const words =
			MODE_WORDS[mode.id] ??
			new RegExp(String.raw`\b${escaped(mode.name)}\b`, "iu");
		return {
			mode,
			outside: new RegExp(`outside ${words.source}`, words.flags),
			words,
		};
	}
);

/** The modes one name of a rule stands for, as the game compares them. */
function modesOf(rule: string): GameMode[] {
	const want = rule.replaceAll(/[#*]/gu, "").trim().toLowerCase();
	const contains = rule.includes("*");
	return GAME_MODES.filter((mode) => {
		const name = mode.name.toLowerCase();
		return contains ? name.includes(want) : name === want;
	});
}

/** The modes of a map, by how its name starts; the longest start wins. */
function modesOfMap(pattern: string): GameMode[] {
	const map = pattern.toLowerCase();
	const starts = (mode: GameMode) =>
		Math.max(
			0,
			...mode.maps.filter((m) => map.startsWith(m)).map((m) => m.length)
		);
	const best = Math.max(0, ...GAME_MODES.map(starts));
	return best === 0 ? [] : GAME_MODES.filter((mode) => starts(mode) === best);
}

/** The modes a rule is tied to; null when it counts in any mode. */
function placesOf({ gamemodes, maps }: CheckedLaw): GameMode[] | null {
	const named: Rules = gamemodes?.any;
	if (named?.length) {
		return named.flatMap(modesOf);
	}
	const byMap = (maps?.any ?? []).map((map) => modesOfMap(map.pattern));
	return byMap.length > 0 && byMap.every((modes) => modes.length > 0)
		? byMap.flat()
		: null;
}

/** The text names a mode ("in Slender", "outside MvM"): the rule must too. */
function toldModeFaults(
	task: CheckedTask,
	places: GameMode[] | null
): string[] {
	const { filter, module, text } = task;
	const left = (filter.gamemodes?.none ?? []).flatMap(modesOf);
	const outside = NAMED_MODES.filter((named) => named.outside.test(text));
	const faults = outside
		.filter(({ mode }) => gameModeTracks(mode, module) && !left.includes(mode))
		.map(({ mode }) => `the text says outside ${mode.name}, the rule does not`);
	const told = EVERYWHERE.test(text)
		? []
		: NAMED_MODES.filter(
				(named) => !outside.includes(named) && named.words.test(text)
			);
	const tracking = GAME_MODES.filter((mode) => gameModeTracks(mode, module));
	const said = [
		...(places ?? (tracking.length <= FEW_MODES ? tracking : [])),
		...left,
	];
	if (told.length > 0 && !told.some(({ mode }) => said.includes(mode))) {
		faults.push(`the text says ${told[0]?.mode.name}, the rule does not`);
	}
	return faults;
}

function placeFaults(task: CheckedTask, places: GameMode[] | null): string[] {
	const { filter, module } = task;
	const faults = (filter.gamemodes?.any ?? [])
		.filter((rule) => rule !== "*" && modesOf(rule).length === 0)
		.map((rule) => `no server runs the mode "${rule}"`);
	if (places?.length && !places.some((mode) => gameModeTracks(mode, module))) {
		faults.push(`"${module}" never happens in ${places[0]?.name}`);
	}
	return [...faults, ...toldModeFaults(task, places)];
}

function mapFaults({ filter, text }: CheckedTask): string[] {
	const rules = filter.maps?.any ?? [];
	const faults = [...text.matchAll(MAP_FILE)]
		.map(([map]) => map.toLowerCase())
		.filter(
			(map) =>
				!rules.some(({ pattern }) => {
					const rule = pattern.toLowerCase();
					return map.includes(rule) || rule.includes(map);
				})
		)
		.map((map) => `the text says ${map}, the rule does not`);
	const wave = WAVE.exec(text)?.groups?.wave;
	if (wave && !rules.some((rule) => rule.wave === Number(wave))) {
		faults.push(`the text says wave ${wave}, the rule counts any wave`);
	}
	return faults;
}

function playerFaults(task: CheckedTask, places: GameMode[] | null): string[] {
	const { filter, text } = task;
	const faults: string[] = [];
	const classes = [
		...(filter.self?.classes ?? []),
		CLASS_CODES[task.module] ?? "",
	];
	const told = [...text.matchAll(AS_CLASS)].map((m) =>
		(m.groups?.name ?? "").toLowerCase()
	);
	if (told.length > 0 && !told.some((name) => classes.includes(name))) {
		faults.push(`the text says ${told[0]}, the rule does not`);
	}
	const top = TOP.exec(text)?.groups?.count;
	if (
		top &&
		task.module === "outlive" &&
		filter.placement?.alive !== Number(top)
	) {
		faults.push(`the text says top ${top}, the rule does not`);
	}
	const { kind, sameTeam } = filter.target ?? {};
	if (kind === "human" && !sameTeam && ROBOTS.test(text)) {
		faults.push("the text says robots, the rule counts players");
	}
	if (
		kind === "human" &&
		!sameTeam &&
		places?.length &&
		places.every((m) => m.law.has("win_wave"))
	) {
		faults.push(
			`the enemies in ${places[0]?.name} are robots, the rule counts players`
		);
	}
	return faults;
}

/** In a round that RED plays, BLU is a boss, robots or who waits: say so. */
function sideFaults(task: CheckedTask, places: GameMode[] | null): string[] {
	const teams = task.filter.self?.teams ?? [];
	const other = teams.includes("blue") && !teams.includes("red");
	if (!(other && places?.length && places.every((mode) => mode.redRound))) {
		return [];
	}
	return OTHER_SIDE.test(task.text)
		? []
		: [
				`BLU is not in the round of ${places[0]?.name}, and the text does not say so`,
			];
}

/** The game has to send the code, and the other player the rule asks for. */
function eventFaults({ filter, module }: CheckedTask): string[] {
	// titan-modes sends the objectives of one mode, by the mode's own file
	const counts =
		sent.has(module) || Object.hasOwn(GAME_MODE_OBJECTIVES, module);
	const faults = counts ? [] : [`nothing counts "${module}"`];
	if (filter.target && alone.has(module)) {
		faults.push(`"${module}" has no other player, the rule asks for one`);
	}
	if (filter.target && !filter.target.sameTeam && HELPS_TEAMMATE.has(module)) {
		faults.push(`"${module}" is done to a teammate, the rule wants an enemy`);
	}
	return faults;
}

/** Everything wrong with a contract, in plain words; empty when it is right. */
export function contractFaults(task: CheckedTask): string[] {
	if (task.filter.gamemodes?.any?.includes(ON_HOLD)) {
		return [];
	}
	const places = placesOf(task.filter);
	return [
		...eventFaults(task),
		...placeFaults(task, places),
		...mapFaults(task),
		...playerFaults(task, places),
		...sideFaults(task, places),
	];
}
