import { expect, test } from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";
import { BALANCE_LIST_IDS, isTextList } from "@hype/contracts/balance/lists";
import { loadSubtitles } from "@hype/contracts/balance/subtitles";

import {
	balanceOverview,
	joinVersions,
	otherVersions,
	weaponFits,
} from "./overview";

loadSubtitles();

const BAT = "tf_weapon_bat";

for (const list of BALANCE_LIST_IDS.filter((id) => !isTextList(id))) {
	test(`${list}: every weapon has a class and a slot (\`bun run balance:pictures\`)`, () => {
		const without = balanceBase(list)
			.filter(({ id }) => weaponFits(id).length === 0)
			.map(({ id, name }) => `${name} (${id})`);
		expect(without).toEqual([]);
	});
}

test("the overview has every weapon with its live stats and votes", () => {
	const rows = balanceOverview("x1000", {
		changes: [
			{ attributes: [{ name: "damage bonus", value: "1.5" }], id: BAT },
		],
		open: [{ id: "vote", weapon: BAT }],
		voted: [BAT],
	});
	expect(rows).toHaveLength(balanceBase("x1000").length);
	expect(rows.find(({ id }) => id === BAT)).toMatchObject({
		fits: ["scout melee"],
		name: "Bat",
		open: ["vote"],
		stats: [{ text: "+50% damage bonus", tone: "good" }],
		voted: true,
	});
	expect(
		rows.filter(({ open, voted }) => voted || open.length > 0)
	).toHaveLength(1);
});

test("a server without votes in its answer still has every weapon", () => {
	expect(balanceOverview("ff2", { changes: [] })).toHaveLength(
		balanceBase("ff2").length
	);
});

test("a subtitle shows its live text in one row", () => {
	const [first] = balanceBase("ma-subtitles");
	const id = first?.id ?? "";
	const rows = balanceOverview("ma-subtitles", {
		changes: [{ attributes: [{ name: "text", value: "One\nTwo" }], id }],
	});
	expect(rows).toHaveLength(balanceBase("ma-subtitles").length);
	expect(rows[0]).toMatchObject({
		id,
		name: first?.name,
		stats: [{ text: "One Two", tone: "plain" }],
	});
});

test("a Strange version with the same stats joins its weapon (#1870)", () => {
	const all = balanceOverview("x1000", {
		changes: [],
		open: [{ id: "vote", weapon: "209" }],
	});
	const rows = joinVersions(all);
	const named = (name: string) => rows.find((row) => row.name === name);
	expect(named("Strange Pistol")).toBeUndefined();
	expect(named("Pistol")?.versions).toEqual([
		{ id: "209", name: "Strange Pistol", open: ["vote"], voted: false },
	]);
	expect(named("Pistol")?.search).toContain("Strange Pistol");
	expect(named("Shotgun (Pyro)")?.versions).toHaveLength(1);
	// Other stats: its own entry.
	expect(named("Strange Fists")).toBeDefined();
	expect(named("Fists")?.versions).toBeUndefined();
});

test("a Strange version that a vote changed stands alone again", () => {
	const rows = joinVersions(
		balanceOverview("x1000", {
			changes: [
				{ attributes: [{ name: "damage bonus", value: "2" }], id: "209" },
			],
			voted: ["209"],
		})
	);
	expect(rows.find(({ id }) => id === "209")?.voted).toBe(true);
});

test("a weapon knows its Strange version and the other way round (#1870)", () => {
	const all = balanceOverview("x1000", {
		changes: [
			{ attributes: [{ name: "damage bonus", value: "2" }], id: "209" },
		],
		open: [{ id: "vote", weapon: "209" }],
	});
	const pistol = all.find(({ name }) => name === "Pistol");
	expect(otherVersions(all, pistol?.id ?? "")).toEqual([
		{
			id: "209",
			name: "Strange Pistol",
			open: ["vote"],
			same: false,
			voted: false,
		},
	]);
	expect(otherVersions(all, "209").map(({ name }) => name)).toEqual([
		"Pistol",
		"Pistol (skins)",
	]);
	expect(otherVersions(all, "nothing")).toEqual([]);
});
