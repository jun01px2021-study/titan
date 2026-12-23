// Small campaigns for the tests of the campaign filters and sorts (#1686).
import type {
	Hub,
	HubCategory,
	HubChallenge,
	HubSet,
	HubStepRules,
	RewardView,
} from "../types";

/** The server's clock in these tests: noon. */
export const NOW = "2026-06-10T12:00:00.000Z";
export const NOW_MS = new Date(NOW).getTime();

export const sampleReward = (
	name: string,
	patch: Partial<RewardView> = {}
): RewardView => ({
	description: "",
	image: "",
	itemId: name,
	label: name,
	legacyItemId: null,
	name,
	quality: "Unique",
	quantity: 1,
	type: "Crate",
	...patch,
});

/** Credits, Gems or XP. */
export const sampleAmount = (name: string, quantity: number): RewardView =>
	sampleReward(name, { quantity, type: "Display" });

export const sampleStep = (
	name: string,
	{
		classes = [],
		maps = [],
		modes = [],
		...patch
	}: Partial<Omit<HubChallenge, "rules">> & {
		classes?: HubStepRules["classes"];
		maps?: string[];
		modes?: string[];
	} = {}
): HubChallenge => ({
	description: null,
	id: name,
	locked: false,
	name,
	owned: false,
	pinned: false,
	points: 10,
	progress: 0,
	rewards: [],
	rules: {
		classes,
		maps: maps.map((pattern) => ({ match: "exact" as const, pattern })),
		modes,
		timeLimit: null,
	},
	status: null,
	unlockAt: null,
	...patch,
});

export const sampleSet = (id: string, patch: Partial<HubSet> = {}): HubSet => ({
	bonusAvailable: null,
	bonusMine: null,
	buckets: ["active"],
	categoryId: "c",
	challenges: [],
	description: "",
	expired: false,
	expiresAt: null,
	hasCode: false,
	host: null,
	id,
	lockedBy: [],
	name: id,
	plusMonths: 0,
	progressPercent: 0,
	rewards: [],
	...patch,
});

export const sampleCategory = (id: string, sets: HubSet[]): HubCategory => ({
	banner: "",
	description: "",
	id,
	name: id,
	sets,
});

export const sampleHub = (categories: HubCategory[]): Hub => ({
	activeCount: 0,
	activeLimit: 10,
	activeWarning: 8,
	categories,
	now: NOW,
});
