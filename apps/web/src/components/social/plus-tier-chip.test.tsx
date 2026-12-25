/// <reference types="bun" />

// The Titan+ loyalty crest on a profile (#534): it names the tier and what the
// tier takes, never how long this player has had Titan+.
import { describe, expect, test } from "bun:test";
import { PLUS_TIERS } from "@hype/contracts/plus-tiers";
import { renderToStaticMarkup } from "react-dom/server";

import { PlusTierChip } from "./plus-tier-chip";

describe("PlusTierChip", () => {
	test("shows the crest of the tier and says what it takes", () => {
		const html = renderToStaticMarkup(<PlusTierChip tier="gold" />);
		expect(html).toContain('data-tier="gold"');
		expect(html).toContain("Gold crest: 1 year or more with Titan+");
	});

	test("every tier of the ladder has a crest and a label", () => {
		for (const tier of PLUS_TIERS) {
			const html = renderToStaticMarkup(<PlusTierChip tier={tier.id} />);
			expect(html).toContain(`data-tier="${tier.id}"`);
			expect(html).toContain(`${tier.name} crest: `);
		}
	});
});
