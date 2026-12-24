/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	base64ToBytes,
	bytesToBase64,
	designOf,
	makingRoom,
} from "./hud-design";

describe("the builder's HUD for the launcher's commands", () => {
	test("a font of any size comes back byte for byte", () => {
		const bytes = Uint8Array.from({ length: 70_001 }, (_, i) => i % 256);
		expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
		expect(bytesToBase64(new Uint8Array())).toBe("");
		expect(bytesToBase64(Uint8Array.of(0, 1, 254, 255))).toBe("AAH+/w==");
	});

	test("the layout goes as it is, each font with its id and file name", async () => {
		const file = new Blob([Uint8Array.of(1, 2, 3)]);
		expect(
			await designOf('{"name":"Mine"}', [
				{ file, id: "upload1", name: "Mine.ttf" },
			])
		).toEqual({
			fonts: [{ data: "AQID", id: "upload1", name: "Mine.ttf" }],
			layout: '{"name":"Mine"}',
		});
	});

	test("the HUD's own older version is told apart from it", () => {
		expect(makingRoom([], "Mine")).toEqual([]);
		expect(makingRoom(["toonhud", "Mine"], "Mine")).toEqual([
			"toonhud",
			"Mine (older)",
		]);
	});
});
