// What the board writes in the panels TF2 fills while you play (your health,
// the map, the names in the kill feed), so the preview shows one believable
// moment of a match. Which panels that moment shows is in hud-moment.ts.

import type { ElementDef, PanelDef, ScreenId } from "@hype/tf-hud";

import { panelKey } from "./layout";
import { type PreviewState, playerAmmo, playerHealth, UBER } from "./moment";

type Sample = string | ((state: PreviewState) => string);

export const PLAYERS = [
	"batters_up",
	"le_sapeur",
	"herr_doktor",
	"Dell_Conagher",
	"tavish.d",
	"pocket.medic",
	"rocket_jumper",
	"crocodile_sniper",
	"pyro_plushie",
	"sandvich_maker",
	"bonk_boy",
	"mvm_tank_fan",
] as const;

const CLASS_NAMES = ["Scout", "Soldier", "Medic", "Engineer", "Sniper"];

/** Text TF2 sets at run time, keyed "screen:element" or "screen:element.part". */
const TEXT: Readonly<Record<string, Sample>> = {
	"classes:hint": "Press a number key to pick a class",
	"classes:teamCount": "12 players",
	"classes:title": "SELECT A CLASS",
	"freezecam:killer.label": "You were killed by",
	"freezecam:killer.name": "rocket_jumper",
	"freezecam:screenshot": "[F5] Save this moment!",
	"game:alert": "Your team captured the point",
	"game:ammo.clip": (state) => String(playerAmmo(state).clip ?? ""),
	"game:ammo.noClip": (state) => String(playerAmmo(state).reserve),
	"game:ammo.reserve": (state) => String(playerAmmo(state).reserve),
	"game:chat.filters": "Filters",
	"game:countdown": "5",
	"game:damage.lastDamage": "62",
	"game:disguise.name": "batters_up",
	"game:disguise.weapon": "Scattergun",
	"game:flags.blueScore": "1",
	"game:flags.playingTo": "Playing to: 3",
	"game:flags.redScore": "2",
	"game:health.max": (state) => String(playerHealth(state).max),
	"game:health.value": (state) => String(playerHealth(state).health),
	"game:hint": "Press E to call for a Medic",
	"game:itemMeter.label": "Charge",
	"game:metal.value": "200",
	"game:streak": "batters_up is on a killing spree!",
	"game:targetId.data": "Health 125 / 125",
	"game:targetId.name": "batters_up",
	"game:timer.overtime": "Overtime",
	"game:timer.serverTime": "24:12",
	"game:timer.setup": "Setup",
	"game:timer.suddenDeath": "Sudden death",
	"game:timer.value": "4:59",
	"game:timer.waiting": "Waiting for players",
	"game:uber.count": "2",
	"game:uber.label": (state) => `ÜberCharge ${UBER[state.uber]}%`,
	"mvm:credits.value": "$400",
	"scores:scoreboard.blueCount": "12 players",
	"scores:scoreboard.blueName": "BLU",
	"scores:scoreboard.blueScore": "2",
	"scores:scoreboard.map": "ctf_2fort",
	"scores:scoreboard.playerName": "batters_up",
	"scores:scoreboard.playerScore": "42",
	"scores:scoreboard.redCount": "11 players",
	"scores:scoreboard.redName": "RED",
	"scores:scoreboard.redScore": "1",
	"scores:scoreboard.server": "titan.tf community server",
	"scores:scoreboard.spectators": "1 spectator: saxton_hale",
	"scores:scoreboard.timeLeft": "14:32",
	"scores:scoreboard.timeLeftLabel": "Server Time Left:",
	"spectator:buyBack": "Hit 'H' to pay 50 credits and RESPAWN INSTANTLY!",
	"spectator:cam": "Switch Camera Mode",
	"spectator:camKey": "[SPACE]",
	"spectator:classOrTeam": "Press [ , ] to Change Class",
	"spectator:map": "map: ctf_2fort",
	"spectator:next": "Cycle Targets (fwd)",
	"spectator:nextKey": "[MOUSE1]",
	"spectator:previous": "Cycle Targets (rev)",
	"spectator:previousKey": "[MOUSE2]",
	"spectator:reinforcements": "Respawn in: 8 seconds",
	"spectator:tip": "Tip: an Engineer's sentry needs metal to go up a level",
	"team:blueCount": "12",
	"team:full": "Teams are full",
	"team:highlander": "Highlander mode",
	"team:map": "ctf_2fort",
	"team:redCount": "11",
	"team:spectateLabel": "SPECTATE",
	"team:title": "SELECT A TEAM",
	"winpanel:winPanel.advancing": "BLU advances",
	"winpanel:winPanel.details": "Round time 4:12",
	"winpanel:winPanel.points": "Points this round:",
	"winpanel:winPanel.reason": "BLU captured the enemy intelligence 3 times",
	"winpanel:winPanel.streakCount": "Count:",
	"winpanel:winPanel.streakLeader": "Highest Killstreak:",
	"winpanel:winPanel.topPlayers": "Top Players:",
	"winpanel:winPanel.winner": "BLU TEAM WINS!",
};

const WORD_ENDINGS = / (button|heading|label|notice|count)$/i;
const NUMBERED = /(\d)(Name|Class|Score)$/;
const COUNT = /Count$/;

/** A row of a table ("player2Name"): a name, a class or a score. */
function numbered(id: string): string | undefined {
	const match = NUMBERED.exec(id);
	if (!match) {
		return;
	}
	const index = Number(match[1]) - 1;
	switch (match[2]) {
		case "Name":
			return PLAYERS[index % PLAYERS.length];
		case "Class":
			return CLASS_NAMES[index % CLASS_NAMES.length];
		default:
			return String(24 - index * 5);
	}
}

/** The text a text panel shows in the preview. */
export function sampleText(
	screen: ScreenId,
	element: ElementDef,
	part: PanelDef | undefined,
	state: PreviewState
): string {
	const sample = TEXT[panelKey(screen, element.id, part?.id)];
	if (sample !== undefined) {
		return typeof sample === "string" ? sample : sample(state);
	}
	const def = part ?? element;
	if (COUNT.test(def.id)) {
		return "2";
	}
	return numbered(def.id) ?? def.name.replace(WORD_ENDINGS, "");
}

/** Parts drawn as a progress bar although TF2 makes them text panels. */
const BARS = new Set(["meter", "meter1", "meter2", "meter3", "meter4"]);

export function isBar(part: PanelDef): boolean {
	return BARS.has(part.id);
}

/** How full a bar is in the preview, from 0 to 1. */
export function barFill(element: string, state: PreviewState): number {
	if (element === "uber") {
		return UBER[state.uber] / 100;
	}
	return element === "itemMeter" ? 1 : 0.6;
}
