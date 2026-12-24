import { describe, expect, test } from "bun:test";
import {
	COMMUNITY_OVERTIME_STAGES,
	communityOvertimeTargets,
} from "@hype/contracts/community-overtime";
import { renderToStaticMarkup } from "react-dom/server";

import { OvertimeBar } from "./overtime-bar";

const overtime = (points: number) => ({
	points,
	stages: communityOvertimeTargets(550, COMMUNITY_OVERTIME_STAGES),
	startedAt: "2026-12-24T17:36:00.000Z",
});

describe("OvertimeBar", () => {
	test("says the next stage, what it gives, your points and the time left", () => {
		const html = renderToStaticMarkup(
			<OvertimeBar left="5d 3h" overtime={overtime(300)} yours={12} />
		);
		expect(html).toContain("Stage 2 of 5 at 550 points: 1 Rare chest");
		expect(html).toContain("12 points from you in Overtime.");
		expect(html).toContain("Ends in 5d 3h");
	});

	test("after the last stage it is full and says so", () => {
		const html = renderToStaticMarkup(
			<OvertimeBar left={null} overtime={overtime(9000)} />
		);
		expect(html).toContain("All Overtime stages are done.");
		expect(html).toContain("width:100%");
		expect(html).not.toContain("from you");
	});
});
