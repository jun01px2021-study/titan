import { describe, expect, test } from "bun:test";

import { isMp3, pipeThrough } from "./encode";

const BYTES = new Uint8Array([0xff, 0xfb, 0, 10, 13]);

describe("pipeThrough", () => {
	test("gives the tool the bytes and returns what it writes", async () => {
		expect(await pipeThrough(["cat"], BYTES)).toEqual(BYTES);
	});

	test("a tool that fails, or writes nothing, throws", async () => {
		await expect(pipeThrough(["false"], BYTES)).rejects.toThrow(
			"false could not convert the sound"
		);
		await expect(pipeThrough(["true"], BYTES)).rejects.toThrow("exit 0");
	});

	test("a tool that is not there is named", async () => {
		await expect(pipeThrough(["no-such-encoder"], BYTES)).rejects.toThrow(
			"no-such-encoder is not installed"
		);
	});
});

test("isMp3 wants an MPEG frame at the start", () => {
	expect(isMp3(BYTES)).toBe(true);
	expect(isMp3(new Uint8Array([0x4d, 0x5a, 0x90]))).toBe(false);
	expect(isMp3(new Uint8Array())).toBe(false);
});
