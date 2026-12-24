// A wallet can only go below zero if something writes a balance without the wallet's
// guarded debit (titantf/titan#816). Every currency change goes through applyDeltas in
// ./wallet.ts: one findOneAndUpdate with a `$gte` guard inside a transaction, plus a
// ledger row. This test fails the build when code outside the wallet `$inc`s or `$set`s
// a profile's credits, gems, lucky coins, tickets, tokens or coloured gems. Test setup and seed code is allowed.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..", "..", "..");
const SKIP_DIRS = new Set(["node_modules", "dist", ".turbo", ".next", "build"]);
const ALLOWED =
	/(?:\.test\.ts$|test-helpers\.ts$|test-kit\.ts$|\.fixtures\.ts$|\/fixtures\/|\/seed|\/testing\.ts$|\/scripts\/soak\/|^packages\/db\/src\/lib\/wallet\.ts$)/u;

const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		if (SKIP_DIRS.has(name)) {
			return [];
		}
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			return walk(path);
		}
		return name.endsWith(".ts") ? [path] : [];
	});

const sources = (): string[] =>
	["apps", "packages"].flatMap((top) =>
		readdirSync(join(ROOT, top))
			.flatMap((name) =>
				["src", "scripts"].map((sub) => join(ROOT, top, name, sub))
			)
			.filter((dir) => {
				try {
					return statSync(dir).isDirectory();
				} catch {
					return false;
				}
			})
			.flatMap(walk)
	);

const UPDATE =
	/\b(?:ProfileModel|collection\(\s*["']profiles["']\s*\))\s*\.\s*(?:updateOne|updateMany|findOneAndUpdate|findByIdAndUpdate|bulkWrite)\s*\(/gu;
const CURRENCY =
	/["']?\b(?:credits|(?:blue|green|red|yellow)?gems|gemsWithdrawable|luckycoins|tickets|tokens)\b["']?\s*:/u;
const OPERATOR = /\$(?:inc|set)\b/u;

describe("wallet writes (#816)", () => {
	test("only the wallet changes a profile's balances", () => {
		const offenders: string[] = [];
		for (const path of sources()) {
			const rel = relative(ROOT, path).replaceAll("\\", "/");
			if (ALLOWED.test(rel)) {
				continue;
			}
			const text = readFileSync(path, "utf8");
			for (const match of text.matchAll(UPDATE)) {
				const call = text.slice(match.index, match.index + 600);
				if (OPERATOR.test(call) && CURRENCY.test(call)) {
					const line = text.slice(0, match.index).split("\n").length;
					offenders.push(`${rel}:${line}`);
				}
			}
		}
		expect(offenders).toEqual([]);
	});

	test("the wallet's debit is guarded against going below zero", () => {
		const wallet = readFileSync(join(import.meta.dir, "wallet.ts"), "utf8");
		expect(wallet).toContain("$gte");
		expect(wallet).toContain("InsufficientFunds");
	});
});
