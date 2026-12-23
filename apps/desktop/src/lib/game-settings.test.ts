/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	GAME_SETTINGS,
	type GameSetting,
	type GameSettingControl,
	type GameSettingGroup,
	GROUPS,
	inGroups,
	labelOf,
	matchesGameSettings,
	sliderAt,
	valueText,
	WORDS,
} from "./game-settings";
import { createGameSettingsMock } from "./mock-game-settings";

const fail = (code: string, message: string) =>
	Object.assign(new Error(message), { code });

const mock = (scenarios: string[] = [], launchOptions = "") =>
	createGameSettingsMock(new Set(scenarios), fail, { launchOptions });

const one = (settings: GameSetting[], id: string) => {
	const found = settings.find((setting) => setting.id === id);
	if (!found) {
		throw new Error(`no setting ${id}`);
	}
	return found;
};

const table = readFileSync(
	join(import.meta.dir, "../../src-tauri/src/game_settings/table.rs"),
	"utf8"
);
const GROUP = /Group::(\w+)/u;
const ID = /\bid: "(\w+)"/gu;
const idsIn = (text: string) => [...text.matchAll(ID)].map(([, id]) => id);

/** The settings of table.rs with their options, in its order. */
const rust = table
	.slice(table.indexOf("pub static SETTINGS"))
	.split("    Setting {\n")
	.slice(1)
	.map((text) => {
		const [id, ...options] = idsIn(text);
		return {
			group: GROUP.exec(text)?.[1]?.toLowerCase(),
			id,
			options: text.includes("Kind::Choice(SOUNDS)")
				? idsIn(table.slice(0, table.indexOf("pub static SETTINGS")))
				: options,
		};
	});

const FOV: GameSettingControl = { max: 90, min: 75, step: 1, type: "slider" };
const VOLUME: GameSettingControl = {
	max: 1,
	min: 0,
	step: 0.05,
	type: "slider",
};

describe("game settings", () => {
	test("every setting and option of the Rust table has words", () => {
		expect(rust.length).toBeGreaterThan(20);
		expect(rust.map(({ id }) => id ?? "").sort()).toEqual(
			Object.keys(WORDS).sort()
		);
		for (const { id, options } of rust) {
			expect(Object.keys(WORDS[id ?? ""]?.options ?? {}).sort(), id).toEqual(
				(options as string[]).toSorted()
			);
		}
	});

	test("the mock has the table's settings, options and order", () => {
		const { settings } = mock().get_game_settings();
		expect(
			settings.map(({ control, group, id }) => ({
				group,
				id,
				options: control.type === "choice" ? control.options : [],
			}))
		).toEqual(
			rust as { group: GameSettingGroup; id: string; options: string[] }[]
		);
		expect(settings.every(({ changed }) => !changed)).toBe(true);
	});

	test("no two settings share a name, and each is in a group", () => {
		const { settings } = mock().get_game_settings();
		const labels = settings.map(({ id }) => labelOf(id));
		expect(new Set(labels).size).toBe(labels.length);
		const groups = inGroups(settings);
		expect(groups.map(({ id }) => id)).toEqual(GROUPS.map(({ id }) => id));
		expect(groups.flatMap((group) => group.settings)).toHaveLength(
			settings.length
		);
		expect(GAME_SETTINGS.meta).toBe(`${settings.length} settings`);
	});

	test("values read the way a player says them", () => {
		expect(valueText({ control: FOV, id: "fov" }, "82")).toBe("82");
		expect(valueText({ control: VOLUME, id: "hitVolume" }, "0.55")).toBe("55%");
		expect(
			valueText({ control: { type: "switch" }, id: "rezoom" }, "off")
		).toBe("Off");
		const limit: GameSettingControl = { options: [], type: "choice" };
		expect(valueText({ control: limit, id: "frameLimit" }, "none")).toBe(
			"No limit"
		);
		expect(valueText({ control: limit, id: "frameLimit" }, null)).toBe(
			"Your own"
		);
	});

	test("a value outside the limits sits at the slider's end", () => {
		const limits = { max: 90, min: 75 };
		expect(sliderAt(limits, "20")).toBe(75);
		expect(sliderAt(limits, "120")).toBe(90);
		expect(sliderAt(limits, "80")).toBe(80);
		expect(sliderAt(limits, null)).toBe(75);
	});

	test("the Downloads search finds them by what they set", () => {
		for (const query of [
			"fov",
			"hit sound",
			"crosshair",
			"game settings",
			"",
		]) {
			expect(matchesGameSettings(query), query).toBe(true);
		}
		expect(matchesGameSettings("mvm upgrade")).toBe(false);
	});
});

describe("the mock's settings", () => {
	test("change, undo one and undo all", () => {
		const api = mock();
		const set = api.set_game_setting({ id: "fov", value: "80" }).settings;
		expect(one(set, "fov")).toMatchObject({
			before: "90",
			changed: true,
			value: "80",
		});
		api.set_game_setting({ id: "hitVolume", value: "0.8000000000000001" });
		api.set_game_setting({ id: "showFps", value: "on" });
		const undone = api.reset_game_settings({ id: "fov" }).settings;
		expect(one(undone, "fov")).toMatchObject({ changed: false, value: "90" });
		expect(one(undone, "hitVolume").value).toBe("0.8");
		const all = api.reset_game_settings({}).settings;
		expect(all.some(({ changed }) => changed)).toBe(false);
	});

	test("autoexec.cfg, long launch options and no TF2", () => {
		const { settings } = mock(["settings-autoexec"]).get_game_settings();
		expect(one(settings, "crosshairColour")).toMatchObject({
			inAutoexec: true,
			value: null,
		});
		expect(mock([], "-novid").get_game_settings().tooLong).toBe(false);
		expect(mock([], "x".repeat(434)).get_game_settings().tooLong).toBe(false);
		expect(mock([], "x".repeat(435)).get_game_settings().tooLong).toBe(true);
		expect(() => mock(["no-tf2"]).get_game_settings()).toThrow(
			"Team Fortress 2 wasn't found"
		);
	});
});
