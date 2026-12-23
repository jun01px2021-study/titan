// Where TF2 puts the panels of its game HUD, for the randomizer's tests
// (#1660): only the numbers the checks measure with, written out by hand, so
// a test needs none of the game's files.

import type { HudDefaults, PanelDefaults } from "@hype/tf-hud/server";

/** "xpos ypos wide tall", then for a text its alignment and size. */
type Row = readonly [place: string, align?: string, size?: number];

const PANELS: Readonly<Record<string, Row>> = {
	ammo: ["r95 r55 94 45"],
	bowCharge: ["r80 r21 60 8"],
	buildings: ["0 0 640 480"],
	capture: ["c-75 c80 150 90"],
	chat: ["10 275 320 120"],
	controlPoints: ["0 410 f0 200"],
	crosshair: ["c-25 c-25 50 50", "center", 9],
	damage: ["0 0 f0 480"],
	demoCharge: ["r80 r21 60 8"],
	disguise: ["10 r70 500 200"],
	flags: ["0 0 f0 480"],
	healTarget: ["c-126 335 252 35"],
	health: ["0 r120 250 120"],
	hitmarker: ["c-25 c-25 50 50", "center", 9],
	itemMeter: ["r162 r52 100 50"],
	killfeed: ["r640 18 628 468"],
	kothTimer: ["c-100 0 200 160"],
	metal: ["r162 r152 116 180"],
	playerClass: ["0 0 f0 480"],
	roundCounter: ["cs-0.5 -2 300 100"],
	targetId: ["c-126 285 252 35"],
	timer: ["cs-0.5 0 130 150"],
	uber: ["r138 r69 200 100"],
};

const PARTS: Readonly<Record<string, Readonly<Record<string, Row>>>> = {
	ammo: {
		bg: ["4 0 90 45"],
		clip: ["4 0 55 40", "south-east", 44],
		low: ["4 0 90 45"],
		noClip: ["0 2 84 40", "south-east", 44],
		reserve: ["59 8 40 27", "south-west", 18],
	},
	chat: { history: ["10 17 260 75", "south-west", 8] },
	damage: { lastDamage: ["c-150 c40 60 20", "center", 24] },
	disguise: { bg: ["10 30 200 32"] },
	flags: {
		leftBg: ["c-140 r75 280 80"],
		rightBg: ["c-140 r75 280 80"],
	},
	health: {
		bonus: ["73 33 55 55"],
		cross: ["75 35 51 51"],
		crossBg: ["73 33 55 55"],
		max: ["76 20 50 18", "center", 9],
		value: ["76 52 50 18", "center", 16],
	},
	itemMeter: {
		bg: ["12 6 100 50"],
		label: ["42 30 41 15", "center", 8],
		meter: ["47 28 30 5"],
	},
	metal: {
		bg: ["5 103 84 42"],
		icon: ["19 116 10 10"],
		value: ["20 112 55 26", "center", 18],
	},
	uber: {
		bg: ["0 0 130 65"],
		clusterIcon: ["2 17 36 36"],
		label: ["30 24 90 15", "west", 11],
		meter: ["30 38 86 8"],
	},
};

function panel([place, textAlignment, size]: Row): PanelDefaults {
	const [xpos = "0", ypos = "0", wide = "0", tall = "0"] = place.split(" ");
	return {
		tall,
		visible: "1",
		wide,
		xpos,
		ypos,
		...(textAlignment && size
			? { face: { family: "TF2", tall: size, weight: 500 }, textAlignment }
			: {}),
	};
}

const panels = (rows: Readonly<Record<string, Row>> = {}) =>
	Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, panel(row)]));

const game = Object.fromEntries(
	Object.entries(PANELS).map(([id, row]) => [
		id,
		{ ...panel(row), parts: panels(PARTS[id]), settings: {} },
	])
);

/** The randomizer reads the game screen only. */
export const TEST_DEFAULTS: HudDefaults = {
	classes: {},
	freezecam: {},
	game,
	menu: {},
	mvm: {},
	scores: {},
	spectator: {},
	team: {},
	winpanel: {},
};
