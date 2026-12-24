// The player docs of the helper levels (#178) quote server rules. This keeps
// the numbers in step with the constants (the other pages are pinned by
// docs-parity.test.ts). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { HELPER_RULES } from "@hype/contracts/helpers";
import { ROLE_LEVELS } from "@hype/contracts/role-levels";

const DOCS = join(import.meta.dir, "../../fumadocs/content/docs");
const doc = (path: string) => readFileSync(join(DOCS, path), "utf8");
const EM_DASH = "—";

describe("community/helpers.mdx", () => {
	const page = doc("community/helpers.mdx");

	test("quotes who is a newcomer and how many they can thank", () => {
		expect(page).toContain(`in the last **${HELPER_RULES.newcomerDays} days**`);
		expect(page).toContain(
			`at least **${HELPER_RULES.minPlaySeconds / 3600} hour**`
		);
		expect(page).toContain(`thank **${HELPER_RULES.maxThanks} players**`);
	});

	test("lists the five levels and from which one staff look", () => {
		for (const { level, name, need } of ROLE_LEVELS.helper.steps) {
			expect(page).toContain(
				`| ${level} | ${name} | ${need} ${need === 1 ? "newcomer" : "newcomers"} |`
			);
		}
		expect(page).toContain(
			`at level ${HELPER_RULES.candidateLevel} and ${ROLE_LEVELS.helper.steps.length}`
		);
	});

	test("is in the community section and has no em dash", () => {
		const meta = JSON.parse(doc("community/meta.json")) as { pages: string[] };
		expect(meta.pages).toContain("helpers");
		expect(page).not.toContain(EM_DASH);
	});
});
