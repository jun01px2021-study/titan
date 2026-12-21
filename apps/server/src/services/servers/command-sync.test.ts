import { describe, expect, test } from "bun:test";
import { Types } from "mongoose";

import { commandSyncWrites, type GeneratedCommand } from "./command-sync";
import generated from "./commands.generated.json";

const row = (command: string, description = `${command} help`) => ({
	alias: "",
	category: "Chat",
	command,
	description,
});

const stored = (c: GeneratedCommand) => ({ ...c, _id: new Types.ObjectId() });

describe("commandSyncWrites (titantf/titan#103)", () => {
	test("adds new commands, updates changed ones and removes the rest", () => {
		const keep = stored(row("!rtd"));
		const changed = stored(row("!vol", "old text"));
		const gone = stored(row("!oldcommand"));
		const { result, writes } = commandSyncWrites(
			[keep, changed, gone],
			[row("!rtd"), row("!vol"), row("!afk")]
		);
		expect(result).toEqual({ added: 1, removed: 1, total: 3, updated: 1 });
		expect(writes).toEqual([
			{
				updateOne: {
					filter: { _id: changed._id },
					update: { $set: row("!vol") },
				},
			},
			{ deleteOne: { filter: { _id: gone._id } } },
			{ insertOne: { document: row("!afk") } },
		]);
	});

	test("an up-to-date list needs no writes", () => {
		const want = [row("!rtd"), row("!vol")];
		const { result, writes } = commandSyncWrites(want.map(stored), want);
		expect(writes).toEqual([]);
		expect(result.added + result.updated + result.removed).toBe(0);
	});

	test("a duplicate stored row (same name, other case) is removed", () => {
		const first = stored(row("!rtd"));
		const dupe = stored(row("!RTD"));
		const { writes } = commandSyncWrites([first, dupe], [row("!rtd")]);
		expect(writes).toEqual([{ deleteOne: { filter: { _id: dupe._id } } }]);
	});

	test("the generated list fits the stored fields and has unique names", () => {
		const names = new Set(generated.map((c) => c.command.toLowerCase()));
		expect(names.size).toBe(generated.length);
		for (const c of generated) {
			expect(c.command.length).toBeLessThanOrEqual(128);
			expect(c.alias.length).toBeLessThanOrEqual(256);
			expect(c.category.length).toBeLessThanOrEqual(64);
			expect(c.description.length).toBeGreaterThan(0);
		}
		expect(generated.some((c) => c.category === "Staff")).toBe(true);
	});
});
