import { describe, expect, test } from "bun:test";

import { KIND, kindLabel, TIERS } from "./kind-meta";

const OLD_WORDS_RE = /\b(jobs?|quests?|challenges?)\b/i;

describe("kind names on the contracts page", () => {
	test("every kind is a contract: no tab or tag says job, quest or challenge", () => {
		for (const meta of Object.values(KIND)) {
			expect(`${meta.label} ${meta.plural}`).not.toMatch(OLD_WORDS_RE);
		}
		for (const tier of Object.values(TIERS)) {
			expect(tier.name).not.toMatch(OLD_WORDS_RE);
		}
		expect(kindLabel({ kind: "job", tier: null })).toBe("Market");
		expect(kindLabel({ kind: "quest", tier: null })).toBe("Daily");
		expect(kindLabel({ kind: "challenge", tier: null })).toBe("Campaign");
		expect(kindLabel({ kind: "class", tier: "grand" })).toBe("Grand Contract");
		expect(TIERS.grand.stamp).toBe("GC");
		// A team contract (#1251) reads "Team" whatever its kind.
		expect(kindLabel({ kind: "job", team: true, tier: null })).toBe("Team");
	});
});
