// Side quests running on the game servers right now (titantf/titan#865,
// #670): the strip on the contracts page. A side quest is a team contract
// one server starts by itself (docs/game/SIDEQUESTS.md); the game reports it
// through `sidequests.start` and `sidequests.complete`.
import { z } from "zod";

export const SIDE_QUEST_KINDS = [
	"escort",
	"protect",
	"defend",
	"destroy",
	"capture",
	"extract",
	"line",
	"crits",
	"noupgrades",
	"giant",
	"money",
	"buster",
	"medic",
	"nest",
	"hotzone",
	"crate",
	"wanted",
	"king",
	"wager",
	"pumpkin",
	"goldrush",
	"ducks",
	"heist",
	"cart",
	"defuse",
	"tank",
	"sniper",
	"supply",
	"laststand",
	"fort",
] as const;

export const runningSideQuestSchema = z.object({
	/** steam://connect target of the server. */
	connect: z.string(),
	endsAt: z.string(),
	/** One line the game wrote ("Walk the Civilian to the marker"). */
	goal: z.string(),
	kind: z.enum(SIDE_QUEST_KINDS),
	/** Display name of the server. */
	server: z.string(),
	startedAt: z.string(),
	/** "both" for a race (#941): RED and BLU each try to win it. */
	team: z.enum(["red", "blue", "both"]),
});

export const runningSideQuestsSchema = z.object({
	now: z.string(),
	quests: z.array(runningSideQuestSchema),
});

export type SideQuestKindName = (typeof SIDE_QUEST_KINDS)[number];
export type RunningSideQuest = z.infer<typeof runningSideQuestSchema>;
export type RunningSideQuests = z.infer<typeof runningSideQuestsSchema>;

/** Player-facing name of each kind. */
export const SIDE_QUEST_NAMES: Record<SideQuestKindName, string> = {
	buster: "Stop the Sentry Buster",
	capture: "Capture and hold",
	cart: "Cart race",
	crate: "Crate drop",
	crits: "Crit window",
	defend: "Defend the spot",
	defuse: "Defuse the bomb",
	destroy: "Destroy",
	ducks: "Duck hunt",
	escort: "Civilian escort",
	extract: "Reach extraction",
	fort: "Defend the fort",
	giant: "Giant hunt",
	goldrush: "Gold rush",
	heist: "Intel heist",
	hotzone: "Hold the hot zone",
	king: "King's guard",
	laststand: "Last stand",
	line: "Hold the line",
	medic: "Revive the Medic",
	money: "Money magnet",
	nest: "Destroy the nest",
	noupgrades: "No upgrades round",
	protect: "Protect the Engineers",
	pumpkin: "Pumpkin harvest",
	sniper: "Sniper nest",
	supply: "Supply run",
	tank: "Stop the rogue Tank",
	wager: "Merasmus' wager",
	wanted: "Wanted",
};

/**
 * Player-facing name of every entry of the team contract pool (#1251): the
 * kinds above and `goal`, the one with law objectives.
 */
export const TEAM_CONTRACT_NAMES: Record<SideQuestKindName | "goal", string> = {
	...SIDE_QUEST_NAMES,
	goal: "Team objectives",
};
