// The campaigns of the special game modes (titantf/titan#1977), by the id in
// their title's key: "event.mode.dodgeball". Every campaign pays one title for
// its last goal. What each campaign asks for is in the server's
// services/challenges/mode-packs-data.ts.
//
// Pure data: web, native and the server import this file.

export interface ModeCampaign {
	/** More modes it counts in: the races are two modes with one campaign. */
	also?: readonly string[];
	/** The campaign's name on the Campaign page. */
	campaign: string;
	/** Where it counts, as `GameMode.name` (./game-modes.ts). */
	mode: string;
}

export const MODE_CAMPAIGNS = {
	"battle-royale": { campaign: "Last One Standing", mode: "Battle Royale" },
	"boss-fight": { campaign: "Boss Rush", mode: "Boss Fight" },
	bowling: { campaign: "Strike Season", mode: "Bowling" },
	"bunny-hop": { campaign: "Hop, Skip and Jump", mode: "Bunny Hop" },
	"class-wars": { campaign: "Class Act", mode: "Class Wars" },
	deathrun: { campaign: "Mind the Traps", mode: "Deathrun" },
	dodgeball: { campaign: "Return to Sender", mode: "Dodgeball" },
	"fort-wars": { campaign: "Hold the Fort", mode: "Fort Wars" },
	freakfortress: { campaign: "Boss Breakers", mode: "Freak Fortress x10" },
	gungame: { campaign: "Through the Arsenal", mode: "Gun Game" },
	jailbreak: { campaign: "Hard Time", mode: "Jailbreak" },
	jump: { campaign: "Up and Away", mode: "Jump" },
	minigames: { campaign: "Game Night", mode: "Minigames" },
	"mobster-vip": { campaign: "Family Business", mode: "Mobster VIP" },
	"prop-hunt": { campaign: "Hide and Seek", mode: "Prop Hunt" },
	racing: {
		also: ["Kart Racing"],
		campaign: "Photo Finish",
		mode: "Team Racing",
	},
	randomizer: { campaign: "Wild Cards", mode: "Randomizer" },
	slide: { campaign: "Slippery Slope", mode: "Slide" },
	"smash-fortress": { campaign: "Free for All", mode: "Smash Fortress" },
	"stop-that-tank": { campaign: "Tank Stoppers", mode: "Stop That Tank" },
	"super-zombie-fortress": {
		campaign: "Safe House",
		mode: "Super Zombie Fortress",
	},
	surf: { campaign: "Surf's Up", mode: "Combat Surf" },
	tf2ware: { campaign: "Microgame Mania", mode: "TF2 Ware" },
	"zombie-mod": { campaign: "Patient Zero", mode: "Zombie Mod" },
} as const satisfies Record<string, ModeCampaign>;
export type ModeCampaignId = keyof typeof MODE_CAMPAIGNS;

/** The names of the modes a campaign counts in. */
export function campaignModes(id: ModeCampaignId): string[] {
	const { also = [], mode }: ModeCampaign = MODE_CAMPAIGNS[id];
	return [mode, ...also];
}

/** The campaign of an id; null for one that is not in the list. */
export const modeCampaign = (id: string): ModeCampaign | null =>
	Object.hasOwn(MODE_CAMPAIGNS, id)
		? MODE_CAMPAIGNS[id as ModeCampaignId]
		: null;
