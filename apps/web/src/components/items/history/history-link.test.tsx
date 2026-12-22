/// <reference types="bun" />
// The links to a copy's history page (/item/<serial>): the market line, the
// trade tile and the inspect link, with no switch to wait for.
import { describe, expect, test } from "bun:test";
import type { ReactNode } from "react";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import {
	HistoryBriefLine,
	HistoryTileLink,
	ItemHistoryLink,
} from "./history-link";

const BRIEF = {
	complete: true,
	foundAt: "2026-11-12T00:00:00.000Z",
	owners: 3,
};

/** Server markup of `node`, before any switch has answered. */
const render = (node: ReactNode): string => renderWithSwitches(node, null);

describe("item history links", () => {
	test("every view links to the copy's history", () => {
		const brief = render(<HistoryBriefLine brief={BRIEF} serial={12_045} />);
		const inspect = render(<ItemHistoryLink serial={12_045} />);
		const tile = render(
			<HistoryTileLink name="Strange Scattergun" serial={12_045}>
				<span>tile</span>
			</HistoryTileLink>
		);
		expect(brief).toContain('href="/item/12045"');
		expect(brief).toContain("3 owners");
		expect(inspect).toContain('href="/item/12045"');
		expect(tile).toContain('href="/item/12045"');
	});
});
