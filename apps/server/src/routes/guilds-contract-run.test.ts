// HTTP tests for the tasks on a picked guild contract (#1655): each member
// reads their own progress, and only this week's answer carries it.
import { describe, expect, test } from "bun:test";

import {
	call,
	crew,
	db,
	registerGuildTestDb,
	type TestUser,
} from "./guilds-test-kit";

const { WEEK_MS, weekStart } = await import("@hype/contracts/guilds-week");
const { pickGuildContract } = await import("../services/guilds/contracts");

const {
	ContractModel,
	ContractRunModel,
	ContractTaskModel,
	GuildContractWeekModel,
} = db;

registerGuildTestDb();

interface RunBody {
	status: string | null;
	tasks: { goal: number; label: string | null; progress: number }[];
}

interface WeekBody {
	contracts: { run?: RunBody }[];
}

/** A run in short: its status, then "task progress/goal" per task. */
const seen = (run: RunBody | undefined): string[] =>
	run
		? [
				run.status ?? "not taken",
				...run.tasks.map((t) => `${t.label} ${t.progress}/${t.goal}`),
			]
		: [];

describe("the tasks of a picked contract", () => {
	test("the tasks carry the viewer's own progress (#1655)", async () => {
		const { guild, member, officer, owner } = await crew();
		const contract = await ContractModel.create({
			enabled: true,
			name: "Two tasks",
		});
		const id = String(contract._id);
		await ContractTaskModel.create([
			{ contractId: id, description: "Kills", goal: 10 },
			{ contractId: id, description: "Wins", goal: 4 },
		]);
		const pickedAt = weekStart(Date.now());
		await pickGuildContract(officer, guild.tag, id, pickedAt);
		const active = await ContractRunModel.create({
			acceptedAt: new Date(pickedAt),
			contractId: id,
			status: "active",
			steamId: member.steamId,
			userId: member.id,
		});
		const mine = { contractId: id, runId: active._id };
		await ContractTaskModel.create([
			{ ...mine, description: "Kills", goal: 10, progress: 7 },
			{ ...mine, description: "Wins", goal: 4, progress: 1 },
		]);
		// A finished run whose task rows are gone reads as done.
		await ContractRunModel.create({
			acceptedAt: new Date(pickedAt),
			contractId: id,
			status: "rewarded",
			steamId: owner.steamId,
			userId: owner.id,
		});
		const read = async (user: TestUser, path = "contracts") => {
			const res = await call("GET", `/${guild.tag}/${path}`, user);
			expect(res.status).toBe(200);
			const { contracts } = (await res.json()) as WeekBody;
			expect(contracts).toHaveLength(1);
			return seen(contracts[0]?.run);
		};
		expect(await read(member)).toEqual(["active", "Kills 7/10", "Wins 1/4"]);
		expect(await read(owner)).toEqual(["rewarded", "Kills 10/10", "Wins 4/4"]);
		// Nobody else's progress: the officer has not taken it.
		expect(await read(officer)).toEqual([
			"not taken",
			"Kills 0/10",
			"Wins 0/4",
		]);

		await GuildContractWeekModel.updateOne(
			{ guildId: guild.id },
			{ $set: { weekStart: new Date(pickedAt - WEEK_MS) } }
		);
		expect(await read(member, "contracts/last-week")).toEqual([]);
	});
});
