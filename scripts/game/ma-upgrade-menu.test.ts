// Machine Attacks upgrade menu (titantf/titan#787): titan-mvm's !upgrades buys
// by the entry's place in TF2's list (ItemUpgrades, then PlayerUpgrades), so
// every entry of the shipped lists has to be one TF2 keeps, and the menu has to
// be wired in. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const LISTS = join(ROOT, "game", "custom", "mvm", "scripts", "ma_pu");
const MODULES = join(
	ROOT,
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting",
	"titan-mvm"
);
const REQUIRED = ["attribute", "icon", "increment", "cap", "cost"];
const STARTS_MENU =
	/UpgradeFiles_OnMapStart\(\)\s*\{\s*UpgradeMenu_OnMapStart\(\);/;

/** Quoted or bare tokens and braces, `//` comments dropped. */
function tokens(text: string): string[] {
	const out: string[] = [];
	const re = /\/\/[^\n]*|"([^"]*)"|([{}])|([^\s{}"]+)/g;
	for (const m of text.matchAll(re)) {
		if (m[0].startsWith("//")) {
			continue;
		}
		out.push(m[1] ?? m[2] ?? m[3] ?? "");
	}
	return out;
}

/** The entries of one block in file order, duplicates kept. */
function entries(text: string, block: string): Record<string, string>[] {
	const t = tokens(text);
	const start = t.findIndex((tok, at) => tok === block && t[at + 1] === "{");
	if (start === -1) {
		return [];
	}
	const found: Record<string, string>[] = [];
	let i = start + 2;
	while (t[i] !== "}") {
		i += 1; // entry name
		expect(t[i]).toBe("{");
		i += 1;
		const entry: Record<string, string> = {};
		while (t[i] !== "}") {
			entry[(t[i] as string).toLowerCase()] = t[i + 1] as string;
			i += 2;
		}
		i += 1;
		found.push(entry);
	}
	return found;
}

describe("Machine Attacks upgrade lists", () => {
	const files = readdirSync(LISTS).filter((f) => f.endsWith(".txt"));

	test("there are lists", () => {
		expect(files.length).toBeGreaterThan(0);
	});

	for (const file of files) {
		test(`${file}: every entry has the five keys TF2 needs and a known ui_group`, () => {
			const text = readFileSync(join(LISTS, file), "utf8");
			const all = [
				...entries(text, "ItemUpgrades"),
				...entries(text, "PlayerUpgrades"),
			];
			expect(all.length).toBeGreaterThan(0);
			for (const entry of all) {
				for (const key of REQUIRED) {
					expect(entry[key], `${file}: ${JSON.stringify(entry)}`).toBeDefined();
				}
				expect(["0", "1", "2", undefined]).toContain(entry.ui_group);
				expect(Number.isFinite(Number(entry.cost))).toBe(true);
			}
		});
	}
});

describe("titan-mvm upgrade menu", () => {
	const files = readFileSync(join(MODULES, "upgrade-files.sp"), "utf8");
	const menu = readFileSync(join(MODULES, "upgrade-menu.sp"), "utf8");

	test("upgrade-files includes the menu and starts it every map", () => {
		expect(files).toContain('#include "upgrade-menu.sp"');
		expect(files).toMatch(STARTS_MENU);
	});

	test("buys through TF2's own upgrade command in a station session", () => {
		const begin = menu.indexOf('new KeyValues("MvM_UpgradesBegin")');
		const buy = menu.indexOf('new KeyValues("MVM_Upgrade")');
		const done = menu.indexOf('new KeyValues("MvM_UpgradesDone")');
		expect(begin).toBeGreaterThan(-1);
		expect(buy).toBeGreaterThan(begin);
		expect(done).toBeGreaterThan(buy);
		expect(menu).toContain('kv.JumpToKey("upgrade", true)');
		expect(menu).toContain('"m_bInUpgradeZone"');
	});

	test("reads the blocks in TF2's order", () => {
		const item = menu.indexOf('UpgradeMenu_ParseBlock(kv, "ItemUpgrades"');
		const player = menu.indexOf('UpgradeMenu_ParseBlock(kv, "PlayerUpgrades"');
		expect(item).toBeGreaterThan(-1);
		expect(player).toBeGreaterThan(item);
	});
});
