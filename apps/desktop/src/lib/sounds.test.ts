/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { GameSetting, GameSettings } from "./game-settings";
import {
	backText,
	firstPick,
	matchesSounds,
	optionNote,
	type SoundCard,
	type SoundEntry,
	type SoundStatus,
	settingProblem,
	soundsArgs,
	soundsOf,
	toPutBack,
	toTurnOn,
	unusableText,
	usedText,
	winnerText,
} from "./sounds";
import { readView } from "./sounds-view";

const card = (id: number, name = `Sound ${id}`): SoundCard => ({
	added: 0,
	author: "earworm",
	id,
	likes: 0,
	name,
	preview: null,
	url: `https://gamebanana.com/sounds/${id}`,
	views: 0,
});

const MINE: SoundEntry = {
	label: "Arena Ding",
	mine: true,
	name: "0-titan-hitsound",
};
const other = (label: string): SoundEntry => ({
	label,
	mine: false,
	name: label,
});
const status = (
	entries: SoundEntry[],
	patch: Partial<SoundStatus> = {}
): SoundStatus => ({
	entries,
	kind: "hit",
	mine: entries.some((entry) => entry.mine)
		? {
				author: "earworm",
				fileName: "hitsound.wav",
				id: 1,
				installedAt: 0,
				licence: "",
				name: "Arena Ding",
				url: "https://gamebanana.com/sounds/1",
			}
		: null,
	off: false,
	...patch,
});

const setting = (
	id: string,
	value: string | null,
	before = value
): GameSetting => ({
	before,
	changed: value !== before,
	control: { type: "switch" },
	group: "hits",
	id,
	inAutoexec: false,
	playOnly: false,
	value,
});
const settings = (
	on: GameSetting,
	which: GameSetting,
	tooLong = false
): GameSettings => ({
	settings: [on, which, setting("killSound", "off")],
	tooLong,
});

describe("the list", () => {
	test("a search stays in its list and order, from two letters", () => {
		const view = { kind: "kill", query: " q ", sort: "liked" } as const;
		expect(soundsArgs(view, 2)).toEqual({
			kind: "kill",
			page: 2,
			query: undefined,
			sort: "liked",
		});
		expect(soundsArgs({ ...view, query: " quake " }, 1).query).toBe("quake");
	});

	test("a sound that moved a page down is there once", () => {
		const page = { more: true, page: 1 };
		const all = soundsOf([
			{ ...page, sounds: [card(1), card(2)] },
			{ ...page, sounds: [card(2), card(3)] },
		]);
		expect(all.map(({ id }) => id)).toEqual([1, 2, 3]);
	});

	test("the search of Downloads finds the page", () => {
		expect(matchesSounds("kill sound")).toBe(true);
		expect(matchesSounds("hitsound")).toBe(true);
		expect(matchesSounds("crosshair")).toBe(false);
	});

	test("what was saved comes back, and only what makes sense", () => {
		expect(readView('{"kind":"kill","sort":"newest","volume":0}')).toEqual({
			kind: "kill",
			query: "",
			sort: "newest",
			volume: 0,
		});
		const start = { kind: "hit", query: "", sort: "popular", volume: 50 };
		for (const saved of [
			null,
			"null",
			"{",
			'{"kind":"x","sort":"updated","volume":900}',
		]) {
			expect(readView(saved)).toEqual(start as ReturnType<typeof readView>);
		}
	});
});

describe("a download with several sounds", () => {
	const option = (id: string, name: string, folder = "", seconds = 1) => ({
		folder,
		id,
		name,
		seconds,
	});

	test("the one with TF2's own file name is ticked first", () => {
		const options = [option("a", "ding.wav"), option("b", "HitSound.wav")];
		expect(firstPick("hit", options)).toBe("b");
		expect(firstPick("kill", options)).toBe("a");
		expect(firstPick("kill", [])).toBeNull();
	});

	test("says how long each is and where it was", () => {
		expect(optionNote(option("a", "a.wav", "loud/low", 1.25))).toBe(
			"1.3 seconds · loud/low"
		);
		expect(optionNote(option("a", "a.wav", "", 0.04))).toBe(
			"Under 0.1 seconds"
		);
		expect(unusableText(1)).toContain("1 more sound in this download doesn't");
		expect(unusableText(3)).toContain("3 more sounds in this download don't");
	});
});

describe("which sound wins", () => {
	test("nothing to say when only one brings it", () => {
		expect(winnerText(status([]))).toBeNull();
		expect(winnerText(status([MINE]))).toBeNull();
	});

	test("the first folder wins, and the note names the others", () => {
		expect(winnerText(status([MINE, other("toonhud")]))).toBe(
			"toonhud has a hit sound too. Yours wins: TF2 uses the first folder in alphabetical order."
		);
		expect(winnerText(status([MINE, other("a"), other("b")]))).toStartWith(
			"a and b have a hit sound too."
		);
		expect(winnerText(status([other("!loud"), MINE]))).toStartWith(
			"!loud wins over Arena Ding:"
		);
		expect(winnerText(status([other("a"), other("b")]))).toStartWith(
			"b has a hit sound too. a wins:"
		);
		expect(winnerText(status([other("a")]))).toBe(
			"It came with something in TF2's custom folder."
		);
	});

	test("one that is turned off is said", () => {
		const off = status([], { mine: status([MINE]).mine, off: true });
		expect(winnerText(off)).toBe("Arena Ding is turned off in Installations.");
	});

	test("after it is removed, says what TF2 plays then", () => {
		expect(backText(status([MINE]), "hit")).toBe(
			"TF2's own hit sound is back."
		);
		expect(backText(undefined, "kill")).toBe("TF2's own kill sound is back.");
		expect(backText(status([MINE, other("toonhud")]), "hit")).toBe(
			"Your hit sound is removed. TF2 now plays the one of toonhud."
		);
	});
});

describe("TF2's own settings", () => {
	const good = settings(
		setting("hitSound", "on"),
		setting("hitSoundKind", "default")
	);
	const wrong = settings(
		setting("hitSound", "off"),
		setting("hitSoundKind", "electro")
	);

	test("only what is wrong changes, and only for this sound", () => {
		expect(toTurnOn("hit", good)).toEqual([]);
		expect(toTurnOn("hit", wrong)).toEqual([
			{ id: "hitSound", value: "on", was: "off" },
			{ id: "hitSoundKind", value: "default", was: "electro" },
		]);
	});

	test("going back restores them, except what the player picked since", () => {
		const now = settings(
			setting("hitSound", "on", "off"),
			setting("hitSoundKind", "default", "notes")
		);
		const old = { hitSound: "off", hitSoundKind: "electro", killSound: "on" };
		expect(toPutBack("hit", now, old)).toEqual([
			{ id: "hitSound", value: null },
			{ id: "hitSoundKind", value: "electro" },
		]);
		expect(toPutBack("hit", now, {})).toEqual([]);
		expect(toPutBack("hit", wrong, old)).toEqual([]);
	});

	test("says why TF2 doesn't play the sound", () => {
		expect(settingProblem("hit", good)).toBeNull();
		expect(settingProblem("hit", wrong)).toEqual({
			fix: "Turn on",
			text: "Hit sounds are turned off in TF2's settings.",
		});
		const electro = settings(
			setting("hitSound", "on"),
			setting("hitSoundKind", "electro")
		);
		expect(settingProblem("hit", electro)?.text).toBe(
			"TF2's settings pick its Electro sound instead."
		);
		const long = settings(
			setting("hitSound", "on", "off"),
			setting("hitSoundKind", "default"),
			true
		);
		expect(settingProblem("hit", long)?.fix).toBeNull();
	});

	test("the message says when it was turned on too", () => {
		const sound = { kind: "kill", name: "Deep Bell" } as const;
		expect(usedText(sound, false)).toBe("Deep Bell is your kill sound now.");
		expect(usedText(sound, true)).toContain("turned on in TF2's settings too");
	});
});
