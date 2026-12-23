/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { isQrMatrix, qrPath } from "./qr";

const RUN = /h(\d+)v1/g;

/** The size of the smallest QR code, with a pattern in place of real data. */
const SAMPLE = {
	rows: Array.from({ length: 21 }, (_, y) =>
		Array.from({ length: 21 }, (_cell, x) =>
			(x * y + x) % 3 === 0 ? "1" : "0"
		).join("")
	),
	size: 21,
};

describe("qrPath", () => {
	test("one rectangle per run of dark modules", () => {
		expect(qrPath({ rows: ["110", "001", "000"], size: 3 })).toBe(
			"M0 0h2v1h-2zM2 1h1v1h-1z"
		);
	});

	test("an empty matrix draws nothing", () => {
		expect(qrPath({ rows: ["00", "00"], size: 2 })).toBe("");
	});

	test("a full row is one run", () => {
		expect(qrPath({ rows: ["111"], size: 3 })).toBe("M0 0h3v1h-3z");
	});

	test("the path covers exactly the dark modules of the sample", () => {
		const dark = SAMPLE.rows.join("").split("1").length - 1;
		const covered = [...qrPath(SAMPLE).matchAll(RUN)].reduce(
			(sum, match) => sum + Number(match[1]),
			0
		);
		expect(covered).toBe(dark);
	});
});

describe("isQrMatrix", () => {
	test("the sample is a square of 0 and 1", () => {
		expect(isQrMatrix(SAMPLE)).toBe(true);
	});

	test("refuses ragged, too small or foreign data", () => {
		expect(isQrMatrix(null)).toBe(false);
		expect(isQrMatrix({ rows: ["10", "01"], size: 2 })).toBe(false);
		const { rows } = SAMPLE;
		expect(isQrMatrix({ rows: rows.slice(1), size: rows.length })).toBe(false);
		expect(
			isQrMatrix({
				rows: [rows[0]?.replace("1", "x") ?? "", ...rows.slice(1)],
				size: rows.length,
			})
		).toBe(false);
	});
});
