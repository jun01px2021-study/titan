// MvM auto-upgrade on the website (titantf/titan#1327): the class plans, the
// upgrade names and the text form of a player's own order are the plugin's.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	MVM_NEVER_MORE,
	MVM_UPGRADE_MORE,
} from "../../packages/contracts/src/mvm-upgrade-extended";
import { MVM_UPGRADE_NAMES } from "../../packages/contracts/src/mvm-upgrade-names";
import {
	groupFirst,
	MVM_CLASSES,
	MVM_UPGRADE_PICKS,
	type MvmUpgradeOrder,
	readUpgradeOrder,
	togglePick,
	upgradeId,
	upgradesOf,
	writeUpgradeOrder,
} from "../../packages/contracts/src/mvm-upgrade-order";
import {
	MVM_UPGRADE_NEVER,
	MVM_UPGRADE_PLANS,
} from "../../packages/contracts/src/mvm-upgrade-plans";
import { PLAYER_SETTINGS } from "../../packages/contracts/src/player-settings";

const MODULES = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting/titan-mvm"
);
const read = (file: string) => readFileSync(join(MODULES, file), "utf8");

/** The rows between the braces of `static|stock const char <name>[][]`. */
const table = (file: string, name: string): string => {
	const text = read(file);
	const start = text.indexOf("{", text.indexOf(`${name}[][]`));
	return text.slice(start, text.indexOf("};", start));
};
const STEP = /^\t"(\w+) (?:extra )?(?:\d+x )?(\w+ [^"]+)",?$/gm;
const NAME = /^\t"([^"]+)", "([^"]+)",?$/gm;

const GUIDE = join(
	import.meta.dir,
	"../../apps/fumadocs/content/docs/servers/mvm-upgrades.mdx"
);
/** The upgrade of "<slot> <attribute>", in small letters. */
const attributeOf = (step: string) =>
	step.slice(step.indexOf(" ") + 1).toLowerCase();

const EXTENDED = "## Extended upgrades";
/** The rows of the page's tables, by name: the extended ones, or all others. */
const guideRows = (extended: boolean) => {
	const [before = "", after = ""] = readFileSync(GUIDE, "utf8").split(
		`${EXTENDED}\n`
	);
	return new Map(
		(extended ? after : before)
			.split("\n")
			.filter((line) => line.startsWith("| "))
			.map((line) => line.split("|").map((cell) => cell.trim()))
			.map((cells) => [cells[1]?.toLowerCase(), cells] as const)
	);
};

const EMPTY: MvmUpgradeOrder = { groups: [], picks: [] };

describe("MvM upgrade order", () => {
	test("the plans and the names are the plugin's", () => {
		const steps = [
			...table("autoupgrade-plans.sp", "s_AutoDefaultPlans").matchAll(STEP),
		];
		expect(steps.length).toBeGreaterThan(300);
		for (const { id, label } of MVM_CLASSES) {
			const plan = steps
				.filter(([, name]) => name === label.toLowerCase())
				.map(([, , step]) => step);
			// A step split in levels is in the plugin's plan twice.
			const once = [...new Set(plan)];
			expect([label, MVM_UPGRADE_PLANS[id]] as unknown).toEqual([label, once]);
		}
		const names = [
			...table("autoupgrade-names.sp", "s_AutoNames").matchAll(NAME),
		].map(([, attribute, name]) => [attribute, name]);
		expect(MVM_UPGRADE_NAMES as unknown).toEqual(names);
	});

	// Players could not get rid of it once it was bought (titantf/titan#1586).
	test("auto-upgrade never buys jump height", () => {
		const jump = "increased jump height";
		for (const { id, label } of MVM_CLASSES) {
			const steps = MVM_UPGRADE_PLANS[id].filter((s) => s.includes(jump));
			expect([label, steps] as unknown).toEqual([label, []]);
		}
		const rest = read("autoupgrade-rest.sp");
		expect(rest).toContain(`#define AUTO_LEFT_OUT "${jump}"`);
		expect(rest).toContain("StrEqual(entry.attr, AUTO_LEFT_OUT, false)");
	});

	// Only what helps against robots is bought (titantf/titan#1693).
	test("the skipped upgrades are the plugin's, and in no plan", () => {
		const never = ["s_AutoNever", "s_AutoNeverStock"].flatMap((name) => [
			...table("autoupgrade-never.sp", name).matchAll(STEP),
		]);
		expect(never.length).toBeGreaterThan(10);
		for (const { id, label } of MVM_CLASSES) {
			const names = ["any", label.toLowerCase()];
			const skipped = never
				.filter(([, name]) => names.includes(name ?? ""))
				.map(([, , step]) => step ?? "");
			expect([label, MVM_UPGRADE_NEVER[id]] as unknown).toEqual([
				label,
				skipped,
			]);
			const banned = new Set(skipped.map(attributeOf));
			const bought = MVM_UPGRADE_PLANS[id].filter((step) =>
				banned.has(attributeOf(step))
			);
			expect([label, bought] as unknown).toEqual([label, []]);
		}
		expect(read("autoupgrade-rest.sp")).toContain(
			"AutoNever_Is(class, entry.attr"
		);
	});

	test("a Medic pays the projectile shield before anything else", () => {
		const medic = MVM_CLASSES.find(({ label }) => label === "Medic")?.id ?? 0;
		expect(MVM_UPGRADE_PLANS[medic][0]).toBe("secondary generate rage on heal");
		expect(read("autoupgrade-spend.sp")).toContain(
			"AutoLists_PaidFirst(held.attr)"
		);
	});

	test("the docs page says buy, late or never for every upgrade", () => {
		const rows = guideRows(false);
		const names = new Map<string, string>(
			MVM_UPGRADE_NAMES.map(([attribute, name]) => [
				attribute.toLowerCase(),
				name.toLowerCase(),
			])
		);
		const missing = [...names.values()].filter((name) => {
			const row = rows.get(name);
			return !row || row.slice(2, 5).every((cell) => cell === "—");
		});
		expect(missing).toEqual([]);
		for (const { id, label } of MVM_CLASSES) {
			const wrong = MVM_UPGRADE_NEVER[id].filter((step) => {
				const never = rows.get(names.get(attributeOf(step)) ?? "")?.[4] ?? "";
				return !(never.includes(label) || never === "Everyone");
			});
			expect([label, wrong] as unknown).toEqual([label, []]);
		}
	});

	// The extended upgrades come after the plan (titantf/titan#1640).
	test("the extended upgrades are the plugin's, and the docs page has them", () => {
		const file = "autoupgrade-extended-data.sp";
		const rows = guideRows(true);
		const names = new Map<string, string>(
			MVM_UPGRADE_NAMES.map(([attribute, name]) => [
				attribute.toLowerCase(),
				name.toLowerCase(),
			])
		);
		const tables = [
			{ cells: [2, 3], name: "s_AutoMore", steps: MVM_UPGRADE_MORE },
			{ cells: [4], name: "s_AutoMoreNever", steps: MVM_NEVER_MORE },
		];
		for (const { cells, name, steps } of tables) {
			const lines = [...table(file, name).matchAll(STEP)];
			expect(lines.length).toBeGreaterThan(20);
			for (const { id, label } of MVM_CLASSES) {
				const plugin = lines
					.filter(([, line]) => line === label.toLowerCase())
					.map(([, , step]) => step);
				expect([label, steps[id] ?? []] as unknown).toEqual([label, plugin]);
				const wrong = (steps[id] ?? []).filter((step) => {
					const row = rows.get(names.get(attributeOf(step)) ?? "") ?? [];
					const cell = cells.map((at) => row[at] ?? "").join(", ");
					return !(cell.includes(label) || cell.includes("Everyone"));
				});
				expect([label, wrong] as unknown).toEqual([label, []]);
			}
		}
	});

	test("a class buys no extended upgrade that is never bought for it", () => {
		for (const { id, label } of MVM_CLASSES) {
			const steps = MVM_UPGRADE_MORE[id] ?? [];
			expect(steps.length).toBeGreaterThan(20);
			expect(new Set(steps).size).toBe(steps.length);
			const never = new Set(
				[...MVM_UPGRADE_NEVER[id], ...(MVM_NEVER_MORE[id] ?? [])].map(
					attributeOf
				)
			);
			const bought = steps.filter((step) => never.has(attributeOf(step)));
			expect([label, bought] as unknown).toEqual([label, []]);
		}
		const spend = read("autoupgrade-extended.sp");
		expect(spend).toContain("AutoOrder_Place(client,");
		expect(read("autoupgrade-rest.sp")).toContain(
			"AutoMore_Never(class, entry.attr)"
		);
	});

	test("no two upgrades of a class have the same id or label", () => {
		for (const { id, label } of MVM_CLASSES) {
			const upgrades = upgradesOf(id);
			expect([label, new Set(upgrades.map((u) => u.id)).size]).toEqual([
				label,
				upgrades.length,
			]);
			expect([
				label,
				new Set(upgrades.map((u) => u.group + u.label)).size,
			]).toEqual([label, upgrades.length]);
		}
	});

	// tests/test-titan-mvm-autoupgrade.sp has the same ids and texts.
	test("ids and texts are the plugin's", () => {
		expect(upgradeId("player health regen")).toBe("3751");
		expect(upgradeId("Primary Damage Bonus")).toBe("dd67");
		expect(upgradeId("canteen critboost")).toBe("05da");
		const headshot = "extended player headshot damage increase";
		expect(upgradeId(headshot)).toBe("a276");
		const text = "1C,6BWC3751dd673751,7zz";
		expect(readUpgradeOrder(text, 6)).toEqual({
			groups: ["B", "W", "C"],
			picks: ["3751", "dd67"],
		});
		for (const classId of [1, 3, 7]) {
			expect(readUpgradeOrder(text, classId)).toEqual(EMPTY);
		}
		const added = writeUpgradeOrder("1BWC,6WBC3751", 3, {
			groups: [],
			picks: ["05da"],
		});
		expect(added).toBe("1BWC,305da,6WBC3751");
		expect(writeUpgradeOrder(added, 1, EMPTY)).toBe("305da,6WBC3751");
	});

	test("picks and groups change as in the menu", () => {
		let order = EMPTY;
		for (let at = 0; at <= MVM_UPGRADE_PICKS; at += 1) {
			order = togglePick(order, `000${at.toString(16)}`);
		}
		expect(order.picks).toHaveLength(MVM_UPGRADE_PICKS);
		expect(order.picks).not.toContain("000a");
		expect(togglePick(order, "0003").picks[3]).toBe("0004");
		const body = groupFirst(order, "B");
		expect(body.groups).toEqual(["B", "W", "C"]);
		expect(groupFirst(body, "C").groups).toEqual(["C", "B", "W"]);
	});

	test("an order of every class fits the setting", () => {
		let text = "";
		for (const { id } of MVM_CLASSES) {
			const picks = upgradesOf(id)
				.slice(0, MVM_UPGRADE_PICKS)
				.map((upgrade) => upgrade.id);
			text = writeUpgradeOrder(text, id, { groups: ["C", "B", "W"], picks });
		}
		const setting = PLAYER_SETTINGS.find(
			({ key }) => key === "mvmUpgradeOrder"
		);
		expect(setting?.type === "text" && setting.maxLength).toBe(480);
		expect(text.length).toBeLessThanOrEqual(480);
	});
});
