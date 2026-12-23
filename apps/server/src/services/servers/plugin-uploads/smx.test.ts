import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { readSmx, SmxError } from "./smx";
import { fakeSmx } from "./smx-fixture.testing";

const ROCKET = {
	author: "Some Author",
	description: "Rockets",
	extensions: [{ file: "dhooks.ext" }, { file: "geoip.ext", required: false }],
	libraries: [{ name: "rocketlib" }, { name: "maybe", required: false }],
	name: "Rocket Fun",
	natives: ["PrintToServer", "LoadGameConfigFile"],
	strings: ["rocket.phrases", "say hello"],
	version: "1.2.3",
};

describe("readSmx", () => {
	test("reads the name, version, author and what the plugin needs", () => {
		for (const packed of [true, false]) {
			expect(readSmx(fakeSmx(ROCKET, packed))).toEqual({
				author: "Some Author",
				description: "Rockets",
				extensions: ["dhooks.ext"],
				libraries: [{ file: "rocketlib.smx", name: "rocketlib" }],
				name: "Rocket Fun",
				phrases: ["rocket.phrases"],
				usesGamedata: true,
				version: "1.2.3",
			});
		}
	});

	test("reads a real compiled plugin the way game/vendor/plugins.json lists it", () => {
		const root = new URL("../../../../../../", import.meta.url);
		const { plugins } = JSON.parse(
			readFileSync(new URL("game/vendor/plugins.json", root), "utf8")
		) as {
			plugins: {
				myinfo: { author?: string; name?: string; version?: string };
				path: string;
			}[];
		};
		expect(plugins.length).toBeGreaterThan(5);
		for (const { myinfo, path } of plugins) {
			const info = readSmx(
				readFileSync(new URL(`game/tf/addons/sourcemod/plugins/${path}`, root))
			);
			expect({
				author: info.author,
				name: info.name,
				version: info.version,
			}).toEqual({
				author: (myinfo.author ?? "").trim(),
				name: (myinfo.name ?? "").trim(),
				version: (myinfo.version ?? "").trim(),
			});
		}
	});

	test("refuses everything else without crashing", () => {
		const good = fakeSmx(ROCKET);
		for (const bytes of [
			new Uint8Array(),
			new TextEncoder().encode("MZ not a plugin, but long enough to look at"),
			good.slice(0, 30),
			good.slice(0, good.length - 12),
		]) {
			expect(() => readSmx(bytes)).toThrow(SmxError);
		}
	});

	test("refuses a file that unpacks to more than it says", () => {
		const bomb = fakeSmx({ strings: ["x".repeat(4000)] });
		new DataView(bomb.buffer).setUint32(11, 300, true);
		expect(() => readSmx(bomb)).toThrow(SmxError);
	});
});
