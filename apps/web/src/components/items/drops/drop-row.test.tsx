/// <reference types="bun" />
// The serial of a drops row links to the copy's history page (/item/<serial>),
// with no switch to wait for.
import { describe, expect, test } from "bun:test";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { SerialLink } from "./drop-row";

const render = (serial: number | null = 12_045) =>
	renderWithSwitches(<SerialLink serial={serial} />, null);

describe("a drops row's serial", () => {
	test("links to the copy's history", () => {
		const html = render();
		expect(html).toContain('href="/item/12045"');
		expect(html).toContain("12,045");
	});

	test("a row of several copies has no serial at all", () => {
		expect(render(null)).toBe("");
	});
});
