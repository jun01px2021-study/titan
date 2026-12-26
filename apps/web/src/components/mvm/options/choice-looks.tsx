"use client";

// The picture of every choice a key of a mission file has (#1618): a class as
// TF2 draws it, a skill as bars, a team as its emblem, and the family's icon
// and colour for the rest, so no choice is text only.

import type { KeyInfo } from "@hype/contracts/mvm/catalog/keys";
import type { ReactNode } from "react";

import { BOT_CLASSES, SKILLS } from "@/lib/mvm/mission";
import { FLAG_GROUPS } from "@/lib/mvm/robot-flags";
import { CLASS_IDS, classLabel, type RobotFace } from "@/lib/mvm/robots";

import { RobotIcon } from "../robot-face";
import { choiceArt } from "./choice-art";
import { type OptionGroup, OptionIcon } from "./look";
import { SkillBars } from "./skill-bars";

export interface LookedOption {
	icon: ReactNode;
	label: string;
	rafmod?: boolean;
	value: string;
}

type Groups = Readonly<Record<string, OptionGroup>>;

const TEAMS: Groups = {
	2: "red",
	3: "blue",
	blu: "blue",
	blue: "blue",
	red: "red",
};

const BOSSES: Groups = {
	hhh: "halloween",
	merasmus: "spell",
	monoculus: "senses",
	skeletonking: "hat",
	skeletonnormal: "boss",
	skeletonsmall: "size",
};

const HUMAN_MODEL: Groups = { 0: "robot", 1: "players", 2: "sapper" };

const JOBS: Groups = {
	default: "auto",
	escortflag: "bomb",
	fetchflag: "bomb",
	followpath: "movement",
	idle: "timer",
	medic: "heal",
	mobber: "players",
	passive: "off",
	pushtocapturepoint: "map",
	sniper: "sniper",
	spy: "cloak",
	suicidebomber: "blast",
};

const SLOTS: Groups = {
	action: "action",
	building: "sentry",
	head: "hat",
	melee: "melee",
	misc: "cosmetic",
	misc2: "cosmetic",
	pda: "build",
	pda2: "cloak",
	primary: "projectile",
	secondary: "weapons",
	taunt: "taunt",
	utility: "item",
};

const SPELLS: Groups = {
	all: "random",
	"ball o' bats": "halloween",
	common: "spell",
	fireball: "fire",
	"healing aura": "heal",
	invisibility: "cloak",
	"meteor shower": "blast",
	minify: "size",
	"pumpkin mirv": "blast",
	rare: "upgrades",
	"summon monoculus": "senses",
	"summon skeletons": "boss",
	superjump: "jump",
	teleport: "teleport",
	"tesla bolt": "shock",
};

const VOICES: Groups = {
	"activate charge": "uber",
	"battle cry": "fight",
	"charge ready": "uber",
	cheers: "taunt",
	"dispenser here": "dispenser",
	go: "speed",
	"good job": "yes",
	help: "call",
	incoming: "call",
	jeers: "no",
	left: "left",
	medic: "heal",
	"move up": "up",
	negative: "no",
	"nice shot": "accuracy",
	no: "no",
	positive: "yes",
	right: "right",
	"sentry ahead": "sentry",
	"sentry here": "sentry",
	spy: "cloak",
	"teleporter here": "teleport",
	thanks: "action",
	yes: "yes",
};

const BUTTONS: Groups = {
	...SLOTS,
	crouch: "down",
	jump: "jump",
	reload: "reload",
	special: "charge",
};

/** The family of every choice, by its key and its value in small letters. */
const CHOICES: Readonly<Record<string, Groups>> = {
	$compare: {
		equal: "equal",
		"greater than": "more",
		"greater than or equal": "more",
		"less than": "less",
		"less than or equal": "less",
	},
	$lookat: {
		aim: "accuracy",
		center: "homing",
		eyes: "senses",
		origin: "movement",
	},
	$modules: {
		aimfollow: "accuracy",
		fakeparent: "movement",
		forwardvelocity: "projectile",
		rotator: "homing",
	},
	action: JOBS,
	actionoverride: JOBS,
	aimat: {
		body: "homing",
		default: "auto",
		feet: "movement",
		head: "sniper",
	},
	behaviormodifiers: { mobber: "players", push: "movement" },
	bosstype: BOSSES,
	botsarehumans: HUMAN_MODEL,
	buildingtype: {
		dispenser: "dispenser",
		sapper: "sapper",
		sentry: "sentry",
		"teleporter entry": "entrance",
		"teleporter exit": "teleport",
	},
	bunnyhop: { 0: "off", 1: "jump", 2: "action" },
	enemyteamforreverse: TEAMS,
	eventpopfile: { halloween: "halloween" },
	extattr: {
		alwaysfireweaponalt: "firerate",
		builddispenserassentrygun: "sentry",
		builddispenserasteleporter: "teleport",
		disablespawnprotectionfix: "spawn",
		ignorebots: "robot",
		ignorebuildings: "build",
		ignorenodamage: "damage",
		ignorenodamageally: "damage",
		ignorenpc: "boss",
		ignoreplayers: "players",
		ignorerealplayers: "players",
		jumpstomp: "jump",
		mediclookatthreats: "heal",
		suppresscanteenuse: "off",
		targetstickies: "blast",
	},
	forceholiday: {
		0: "off",
		1: "banner",
		2: "halloween",
		halloween: "halloween",
	},
	humansmustjointeam: TEAMS,
	keepaway: {
		all: "players",
		"all except target": "players",
		allies: "robot",
		"allies except target": "robot",
		enemies: "fight",
		"enemies except target": "fight",
		target: "accuracy",
	},
	preferteam: TEAMS,
	rocketjump: { 0: "off", 1: "jump", 2: "reload" },
	setcreditteam: TEAMS,
	skin: { 0: "tank", 1: "boss" },
	slot: SLOTS,
	spelldropforbotsinteam: TEAMS,
	support: { 1: "endless", limited: "count" },
	teamnum: TEAMS,
	// Spells, voice lines, buttons and weapon slots; no word is in two of them
	// with another meaning.
	type: { ...SPELLS, ...VOICES, ...BUTTONS },
	usehumanmodel: HUMAN_MODEL,
	weaponrestrictions: {
		buildingonly: "sentry",
		meleeonly: "melee",
		pdaonly: "build",
		primaryonly: "projectile",
		secondaryonly: "weapons",
	},
};

const byWord = (groups: Groups) => new Map(Object.entries(groups));
const GROUPS = new Map(
	Object.entries(CHOICES).map(([key, groups]) => [key, byWord(groups)])
);

/** The family of a choice; null for a value the lists do not have. */
export const choiceGroup = (key: string, value: string): OptionGroup | null =>
	GROUPS.get(key.toLowerCase())?.get(value.trim().toLowerCase()) ?? null;

const OBJECTIVE_LOOKS: ReadonlyMap<string, RobotFace["look"]> = new Map([
	["destroysentries", "buster"],
	["engineer", "engineer"],
	["sniper", "sniper"],
	["spy", "spy"],
]);

/** The picture of a choice that is more than its family's icon. */
function ownPicture(key: string, value: string): ReactNode {
	const word = value.trim().toLowerCase();
	if (key.toLowerCase() === "skill") {
		const at = SKILLS.findIndex((skill) => skill.toLowerCase() === word);
		return at < 0 ? null : <SkillBars level={at + 1} />;
	}
	const look =
		key.toLowerCase() === "objective" ? OBJECTIVE_LOOKS.get(word) : undefined;
	return look ? (
		<RobotIcon face={{ giant: false, look }} size="sm" />
	) : (
		choiceArt(key.toLowerCase(), word)
	);
}

/** Whether a choice has a picture of its own, and not just its key's. */
export const hasChoiceLook = (key: string, value: string): boolean =>
	choiceGroup(key, value) !== null || ownPicture(key, value) !== null;

/** The choices of a key, each with its picture. */
export const choiceOptions = ({
	choices = [],
	group,
	key,
}: Pick<KeyInfo, "choices" | "group" | "key">): LookedOption[] =>
	choices.map((choice) => ({
		...choice,
		icon: ownPicture(key, choice.value) ?? (
			<OptionIcon group={choiceGroup(key, choice.value) ?? group} />
		),
	}));

const slot = (value: string, label: string): LookedOption => ({
	icon: <OptionIcon group={choiceGroup("slot", value) ?? "weapons"} />,
	label,
	value,
});

export const SLOT_OPTIONS: readonly LookedOption[] = [
	slot("primary", "Primary"),
	slot("secondary", "Secondary"),
	slot("melee", "Melee"),
	slot("building", "Building"),
	slot("pda", "PDA"),
	slot("pda2", "Second PDA"),
	slot("utility", "Utility"),
	slot("action", "Action"),
	slot("head", "Hat"),
	slot("misc", "Cosmetic"),
	slot("misc2", "Second cosmetic"),
	slot("taunt", "Taunt"),
];

export const CLASS_OPTIONS: readonly LookedOption[] = BOT_CLASSES.map(
	(value) => ({
		icon: (
			<RobotIcon face={{ giant: false, look: CLASS_IDS[value] }} size="sm" />
		),
		label: classLabel(value),
		value,
	})
);

/** A robot's traits, under the names the robot's own settings give them. */
export const TRAIT_OPTIONS: readonly LookedOption[] = FLAG_GROUPS.flatMap(
	({ flags }) =>
		flags.map(({ flag, group, label }) => ({
			icon: <OptionIcon group={group} />,
			label,
			value: flag,
		}))
);

/** The options with the value as the file has it, whatever its case. */
export function optionsFor(
	options: readonly LookedOption[],
	value: string
): LookedOption[] {
	let known = value === "";
	const own = options.map((option) => {
		const same = option.value.toLowerCase() === value.trim().toLowerCase();
		known ||= same;
		return same ? { ...option, value } : option;
	});
	return known
		? own
		: [...own, { icon: <OptionIcon group="other" />, label: value, value }];
}
