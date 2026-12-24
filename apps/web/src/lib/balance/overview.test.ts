import { expect, test } from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";
import { BALANCE_LIST_IDS, isTextList } from "@hype/contracts/balance/lists";
import { loadSubtitles } from "@hype/contracts/balance/subtitles";

import { balanceOverview, weaponFits } from "./overview";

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
