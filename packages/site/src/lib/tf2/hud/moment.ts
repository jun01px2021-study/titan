// The moment of a match the board shows, and which panels it shows. The
// moment is a round on the screen's map, in a game mode you pick (capture
// the flag, control points, King of the Hill), playing a class you pick: the
// class decides the meters TF2 shows (Über for the Medic, metal and buildings
// for the Engineer). The health, ammo and Über states light the theme's
// state colours.
// TF2 swaps some panels in and out at run time whatever the file says (the
// clip or the no clip number, the round timer, the class meters), so the
// file's "visible" alone cannot tell. A panel the moment does not show is
// still on the board, as an outline you can pick and move; picked, it draws.

import type { ScreenId } from "@hype/tf-hud";
import type { TfClass } from "@hype/tf-stage";

import { panelKey } from "./layout";

/** A game state the preview can show. */
export interface PreviewState {
	ammo: "full" | "low";
	/** The class you play. */
	cls: TfClass;
	health: "normal" | "buffed" | "low";
	objective: "ctf" | "cp" | "koth";
	uber: "charging" | "full";
}

export const START_STATE: PreviewState = {
	ammo: "full",
	cls: "soldier",
	health: "normal",
	objective: "ctf",
	uber: "charging",
};

export const STATE_PICKS = {
	ammo: [
		{ id: "full", name: "Ammo" },
		{ id: "low", name: "Low" },
	],
	health: [
		{ id: "normal", name: "Health" },
		{ id: "buffed", name: "Overheal" },
		{ id: "low", name: "Low" },
	],
	objective: [
		{ id: "ctf", name: "CTF" },
		{ id: "cp", name: "Points" },
		{ id: "koth", name: "KOTH" },
	],
	uber: [
		{ id: "charging", name: "Über" },
		{ id: "full", name: "Ready" },
	],
} as const satisfies {
	[K in Exclude<keyof PreviewState, "cls">]: readonly {
		id: PreviewState[K];
		name: string;
	}[];
};

/** Each class's health, and its first weapon's clip and the ammo it carries. */
const CLASS_NUMBERS: Readonly<
	Record<TfClass, { clip?: number; health: number; reserve: number }>
> = {
	demoman: { clip: 4, health: 175, reserve: 16 },
	engineer: { clip: 6, health: 125, reserve: 32 },
	heavy: { health: 300, reserve: 200 },
	medic: { clip: 40, health: 150, reserve: 150 },
	pyro: { health: 175, reserve: 200 },
	scout: { clip: 6, health: 125, reserve: 32 },
	sniper: { health: 125, reserve: 25 },
	soldier: { clip: 4, health: 200, reserve: 20 },
	spy: { clip: 6, health: 125, reserve: 24 },
};

const HEALTH_SHARE = { buffed: 1.5, low: 0.2, normal: 1 } as const;

/** Your health and the most your class starts with. */
export function playerHealth({ cls, health }: PreviewState): {
	health: number;
	max: number;
} {
	const max = CLASS_NUMBERS[cls].health;
	return { health: Math.round(max * HEALTH_SHARE[health]), max };
}

/** The ammo your class's first weapon shows; one without a clip has only the reserve. */
export function playerAmmo({ ammo, cls }: PreviewState): {
	clip?: number;
	reserve: number;
} {
	const { clip, reserve } = CLASS_NUMBERS[cls];
	if (ammo === "full") {
		return { clip, reserve };
	}
	return { clip: clip && 1, reserve: Math.round(reserve * 0.1) };
}

/** How full the ÜberCharge is, in percent. */
export const UBER = { charging: 64, full: 100 } as const;

type Shows = boolean | ((state: PreviewState) => boolean);

const hasClip = (state: PreviewState) =>
	CLASS_NUMBERS[state.cls].clip !== undefined;
const onPoints = (state: PreviewState) => state.objective !== "ctf";
const playing =
	(...classes: TfClass[]) =>
	(state: PreviewState) =>
		classes.includes(state.cls);

/** Keyed "screen:element" or "screen:element.part"; the rest follow their file. */
const MOMENTS: Readonly<Record<string, Shows>> = {
	// Picking your first class: TF2 offers Cancel only once you have one.
	"classes:cancel": false,
	"freezecam:killer.nemesis": false,
	"freezecam:screenshot": true,
	// The killer's Rocket Launcher is stock: TF2 shows the item only when not.
	"freezecam:weapon": false,
	"game:ammo": (state) => state.cls !== "medic",
	"game:ammo.clip": hasClip,
	"game:ammo.low": (state) => state.ammo === "low",
	"game:ammo.noClip": (state) => !hasClip(state),
	"game:ammo.reserve": hasClip,
	"game:bossHealth": false,
	"game:bowCharge": playing("sniper"),
	"game:buildings": playing("engineer"),
	"game:capture": onPoints,
	"game:chat.filters": false,
	"game:chat.input": false,
	"game:controlPoints": onPoints,
	"game:demoCharge": playing("demoman"),
	"game:disguise": playing("spy"),
	"game:disguise.model": false,
	"game:flags": (state) => state.objective === "ctf",
	"game:flags.carried": false,
	"game:health.bonus": (state) => state.health !== "normal",
	// TF2 writes the most your class has only while you have less.
	"game:health.max": (state) => state.health === "low",
	"game:itemMeter": playing("scout"),
	"game:kothTimer": (state) => state.objective === "koth",
	"game:metal": playing("engineer"),
	// The 3D model is TF2's default, so the flat picture stays off.
	"game:playerClass.image": false,
	"game:playerClass.imageBg": false,
	"game:playerClass.spy": false,
	"game:streak": false,
	"game:targetId": false,
	"game:targetId.health": false,
	"game:timer": (state) => state.objective !== "koth",
	"game:timer.overtime": false,
	"game:timer.serverTime": false,
	"game:timer.setup": false,
	"game:timer.suddenDeath": false,
	"game:timer.waiting": false,
	"game:uber": playing("medic"),
	"game:uber.count": false,
	"game:uber.meter1": false,
	"game:uber.meter2": false,
	"game:uber.meter3": false,
	"game:uber.meter4": false,
	"game:uber.resist": false,
	"game:voice": false,
	"game:weaponSelection": false,
	// The main menu before you join a server: TF2 shows the in-game buttons,
	// promo codes and notifications only when they apply, and your rank.
	"menu:backToReplays": false,
	"menu:callVote": false,
	"menu:disconnect": false,
	"menu:mute": false,
	"menu:notificationsButton": false,
	"menu:promoCodes": false,
	"menu:rank": true,
	"menu:reportPlayer": false,
	"menu:requestCoach": false,
	"menu:resume": false,
	"menu:vr": false,
	"mvm:boss": false,
	"mvm:credits": true,
	// The board shows a wave under way; the ready panel is up between waves.
	"mvm:ready": false,
	"mvm:summary": false,
	// The file hides the class model; the scoreboard shows it in code, outside MvM.
	"scores:scoreboard.classModel": true,
	"scores:scoreboard.duelStats": false,
	"scores:scoreboard.mvm": false,
	// Only Arena has a queue to play.
	"scores:scoreboard.queue": false,
	"winpanel:arenaWinPanel": false,
	"winpanel:mvmWinPanel": false,
	"winpanel:winPanel.advancing": false,
};

/** What Mann vs. Machine takes off the game HUD: its own wave status stands there. */
const NOT_IN_MVM: ReadonlySet<string> = new Set([
	"capture",
	"controlPoints",
	"flags",
	"kothTimer",
	"roundCounter",
	"teamStatus",
	"timer",
]);

/**
 * Whether TF2 keeps a panel of the game HUD up under another screen: all of
 * it under the round's win panel, all but the objectives in MvM, and for a
 * spectator only the watched player's name and health (CSpectatorTargetID).
 */
export function staysUnder(screen: ScreenId, element: string): boolean {
	switch (screen) {
		case "winpanel":
			return true;
		case "mvm":
			return !NOT_IN_MVM.has(element);
		case "spectator":
			return element === "spectatorTargetId";
		default:
			return false;
	}
}

/**
 * Whether the moment shows a panel: the moment's own rule, or else what
 * TF2's file says (`visible` "0" is off).
 */
export function inMoment(
	screen: ScreenId,
	key: { element: string; part?: string },
	visibleInFile: string | undefined,
	state: PreviewState
): boolean {
	const shows = MOMENTS[panelKey(screen, key.element, key.part)];
	if (shows === undefined) {
		return visibleInFile !== "0";
	}
	return typeof shows === "function" ? shows(state) : shows;
}
