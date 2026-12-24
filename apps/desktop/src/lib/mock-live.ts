// Browser mock of `live_events` (src-tauri/src/live_events.rs). Shaped like
// GET /api/play/live on 19 Dec 2026 after the launcher maps it. No pictures
// from outside: the mock makes no requests to titan.tf or Steam, so the
// legend shows its bundled class picture and the goal no faces. The
// `live-none` scenario is a quiet day with nothing running, so the row hides;
// `live-campaign` adds a limited campaign that opens in six days (#1684),
// `live-overtime` has the goal met and its week in Overtime (#1970).
import {
	COMMUNITY_OVERTIME_STAGES,
	communityOvertimeTargets,
} from "@hype/contracts/community-overtime";

import type { LiveEvents } from "./live-events";

const HOUR = 3_600_000;
const inHours = (hours: number) =>
	new Date(Date.now() + hours * HOUR).toISOString();

export const mockLiveEvents: LiveEvents = {
	goal: {
		avatars: [],
		expiresAt: inHours(86.1),
		goal: 100_000_000,
		name: "Damage Tanks",
		participants: 57,
		percent: 20.56,
		progress: 20_561_862,
		reward: "Legendary chest",
		rewardItem: {
			description: "Open this chest to obtain a random item from the game.",
			image: null,
			name: "Chest",
			quality: "Legendary",
		},
		rewardTop:
			"Places 1 to 100 get more when the week ends, up to 3 Legendary chests and 1,000 gems.",
		yourPoints: 18_206,
	},
	legend: {
		art: null,
		className: "pyro",
		health: 4_993_491,
		maxHealth: 5_000_000,
		name: "Eightsheer",
		numeral: "IV",
		phaseLabel: "Armour",
	},
	next: {
		name: "Leeroy",
		numeral: "V",
		wakesAt: inHours(4.2),
	},
	raid: {
		endsAt: inHours(14.6),
		gamemode: "x1000",
		multiplier: 2,
		servers: 5,
	},
};

/** A quiet day: no legend awake, no raid, no goal running. */
export const noLiveEvents: LiveEvents = {
	goal: null,
	legend: null,
	next: null,
	raid: null,
};

/** A goal met early: its week goes on in Overtime. */
const overtimeGoal: LiveEvents["goal"] = {
	avatars: [],
	expiresAt: inHours(86.1),
	goal: 550,
	name: "Win Waves",
	overtime: {
		points: 310,
		stages: communityOvertimeTargets(550, COMMUNITY_OVERTIME_STAGES),
		startedAt: inHours(-20),
	},
	participants: 57,
	percent: 100,
	progress: 550,
	reward: "Legendary chest",
	rewardTop: null,
};

/** What `live_events` answers in this mock scenario. */
export function mockLive(scenarios: ReadonlySet<string>): LiveEvents {
	if (scenarios.has("live-none")) {
		return noLiveEvents;
	}
	if (scenarios.has("live-overtime")) {
		return { ...mockLiveEvents, goal: overtimeGoal };
	}
	if (!scenarios.has("live-campaign")) {
		return mockLiveEvents;
	}
	const campaign = {
		endsAt: inHours(9 * 24 + 3.5),
		image: null,
		name: "New Year",
		startsAt: inHours(6 * 24 + 3.5),
	};
	return { ...mockLiveEvents, campaign };
}
