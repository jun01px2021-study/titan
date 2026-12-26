import { describe, expect, test } from "bun:test";

import { ellipsize, fitTagText, TAG_FONT, textEm } from "./tag-fit";

const WIDTH = 70;

/** Every line of a fit stays within the tag face. */
function fits(text: string): boolean {
	const { lines, size } = fitTagText(text, WIDTH);
	return lines.every((line) => textEm(line) * size <= WIDTH + 1e-9);
}

describe("fitTagText", () => {
	test("a short name prints on one line at full size", () => {
		expect(fitTagText("Boss", WIDTH)).toEqual({
			lines: ["Boss"],
			size: TAG_FONT.max,
		});
	});

	test("a name sized to fill the width is not cut (#1534)", () => {
		expect(fitTagText("Umamusume", WIDTH).lines).toEqual(["Umamusume"]);
	});

	test("a long unbroken name shrinks, then ends in … (#1305)", () => {
		const fit = fitTagText(`SL${"A".repeat(40)}`, WIDTH);
		expect(fit.size).toBe(TAG_FONT.min);
		expect(fit.lines).toHaveLength(1);
		expect(fit.lines[0]?.startsWith("SLAAA")).toBe(true);
		expect(fit.lines[0]?.endsWith("…")).toBe(true);
	});

	test("a name of several words splits over two balanced lines", () => {
		const fit = fitTagText("The Most Honourable Gentleman", WIDTH);
		expect(fit.lines).toEqual(["The Most Honourable", "Gentleman"]);
		expect(fit.size).toBeGreaterThan(TAG_FONT.min);
		expect(fit.size).toBeLessThanOrEqual(TAG_FONT.maxTwoLines);
	});

	test("every line stays on the tag face", () => {
		for (const name of [
			"SLAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
			"WWWWWWWWWWWWWWWW",
			"mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm",
			"名前名前名前名前名前名前名前名前",
			"A very very very very very long sentence of a name tag",
			"x",
		]) {
			expect(fits(name)).toBe(true);
		}
	});

	test("blank text prints nothing", () => {
		expect(fitTagText("   ", WIDTH).lines).toEqual([]);
	});
});

describe("ellipsize", () => {
	test("keeps a line that fits", () => {
		expect(ellipsize("Tag", 10)).toBe("Tag");
	});

	test("cuts a line that does not, without a space before the …", () => {
		const cut = ellipsize("Long name here", 5);
		expect(cut.endsWith("…")).toBe(true);
		expect(cut).not.toContain(" …");
		expect(textEm(cut)).toBeLessThanOrEqual(5);
	});
});
