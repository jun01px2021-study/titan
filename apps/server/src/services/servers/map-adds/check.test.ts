import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import { bspProblem, checkFile, navProblem, popProblem } from "./check";
import { MapAddRefused } from "./errors";
import { fakeBsp, streamOf } from "./fakes.testing";

const POP = `WaveSchedule
{
	StartingCurrency 400
	Wave // the first
	{
		WaveSpawn { Name "a" }
	}
	Wave
	{
	}
}`;

const edited = (at: number, value: number, size?: number) => {
	const bytes = fakeBsp(0, size);
	new DataView(bytes.buffer).setInt32(at, value, true);
	return bytes;
};

describe("bspProblem", () => {
	test("takes a Team Fortress 2 map", () => {
		expect(bspProblem(fakeBsp(), 2048)).toBeNull();
	});

	test("refuses another file, another game and half a header", () => {
		expect(bspProblem(new TextEncoder().encode("PK\u0003\u0004"), 4)).toContain(
			"not a map file"
		);
		expect(bspProblem(edited(4, 21), 2048)).toContain("another game");
		expect(bspProblem(fakeBsp().subarray(0, 500), 2048)).toContain("cut off");
	});

	test("refuses contents that lie outside the file", () => {
		const bytes = edited(8, 2000);
		new DataView(bytes.buffer).setInt32(12, 100, true);
		expect(bspProblem(bytes, 2048)).toContain("past the end");
		expect(bspProblem(bytes, 2100)).toBeNull();
		expect(bspProblem(edited(8, -1), 2048)).toContain("past the end");
	});
});

describe("navProblem", () => {
	const nav = (magic: number, version: number) => {
		const bytes = new Uint8Array(16);
		const view = new DataView(bytes.buffer);
		view.setUint32(0, magic, true);
		view.setUint32(4, version, true);
		return bytes;
	};

	test("knows a navigation mesh by its first bytes", () => {
		expect(navProblem(nav(0xfe_ed_fa_ce, 16))).toBeNull();
		expect(navProblem(nav(1, 16))).toContain("not a navigation mesh");
		expect(navProblem(nav(0xfe_ed_fa_ce, 99))).toContain("99");
		expect(navProblem(new Uint8Array())).toContain("not a navigation mesh");
	});
});

describe("popProblem", () => {
	test("wants plain text with waves", () => {
		expect(popProblem(POP)).toBeNull();
		expect(popProblem("WaveSchedule { }")).toContain("no waves");
		expect(popProblem(`${POP}\u0000`)).toContain("not plain text");
	});
});

describe("checkFile", () => {
	const file = { kind: "bsp" as const, name: "koth_a.bsp", size: 2048 };

	test("gives the SHA-256 of the whole file, however it is cut", async () => {
		const bytes = fakeBsp(3);
		const sha256 = createHash("sha256").update(bytes).digest("hex");
		expect(
			await checkFile(
				file,
				streamOf(
					bytes.subarray(0, 3),
					bytes.subarray(3, 1500),
					bytes.subarray(1500)
				)
			)
		).toBe(sha256);
	});

	test("refuses a file of another size and names the file", async () => {
		const answer = checkFile(file, streamOf(fakeBsp().subarray(0, 2000)));
		await expect(answer).rejects.toThrow(
			"koth_a.bsp has 2000 bytes instead of 2048"
		);
		await expect(answer).rejects.toBeInstanceOf(MapAddRefused);
	});
});
