// What the suites of the daily contract editor share (#1699): the staff member
// and a contract as the website sends it.
import type { DailyContractInput } from "@hype/contracts/daily-contracts";
import { mongoose } from "@hype/db";

export const STAFF = {
	id: new mongoose.Types.ObjectId(),
	name: "Staff",
	steamId: "1",
};

export const TASK: NonNullable<DailyContractInput["task"]> = {
	classes: [],
	code: "kill",
	gamemodes: [],
	maps: [],
	teams: [],
};

export const input = (
	fields: Partial<DailyContractInput> = {}
): DailyContractInput => ({
	description: "Get kills",
	enabled: true,
	endsAt: null,
	frequency: "normal",
	goal: 25,
	hard: false,
	pay: null,
	plusOnly: false,
	rarity: null,
	scope: "player",
	startsAt: null,
	task: TASK,
	timeLimitHours: null,
	...fields,
});
