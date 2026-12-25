// The Item Designer's kinds registry and the `function` string of every
// kind. (The WAV bytes: ./wav.test.ts. Name tags and the text kinds:
// ./workshop-text.test.ts.)
import { describe, expect, test } from "bun:test";

import { idOfPiece } from "./flair-piece";
import { PIECE_START } from "./flair-piece-options";
import { parseEffectFunction } from "./item-effect-functions";
import { ITEM_FUNCTION_MAX_LENGTH } from "./staff-item-kinds";
import { wavByteLength } from "./wav";
import {
	AUDIO_UPLOAD_BODY_LIMIT,
	AUDIO_UPLOAD_MAX_BYTES,
	DESIGNER_KINDS,
	designerKind,
	designerKindForItemType,
	designFunction,
	gameSoundFile,
	isSoundKind,
	isTextKind,
	outputSampleRate,
	SOUND_MAX_SECONDS,
	SOUND_TOLERANCE_MS,
	soundFunctionName,
} from "./workshop-designer";

/** A sound file name the game accepts. */
const SAFE_SOUND_NAME = /^ws_[a-z0-9_]{1,61}$/;

describe("the kinds registry", () => {
	test("ids are unique; the workshop item types are exact", () => {
		expect(new Set(DESIGNER_KINDS.map((k) => k.id)).size).toBe(
			DESIGNER_KINDS.length
		);
		expect(DESIGNER_KINDS.map((k) => k.itemType).sort()).toEqual(
			[
				"Badge",
				"Battle Call",
				"Building Title",
				"Charge Reaction",
				"Chat Bubble",
				"Chat Dye",
				"Dead Tag",
				"Death Card",
				"Death Cry",
				"Death Ragdoll",
				"Dispenser Theme",
				"Emote",
				"Gravestone Message",
				"Hud Title",
				"Join Message",
				"Join Team Message",
				"Leave Message",
				"Medic Cry",
				"Mention Sound",
				"Name Dye",
				"Name Tag",
				"Paint Can",
				"Player Title",
				"Prefix Divider",
				"REM",
				"Site Look",
				"Site Look",
				"Site Look",
				"Spawn Music",
				"Spectator Tag",
				"Taunt Reaction",
				"Trail",
				"Ubercharge Reaction",
				"Upgrade Station Music",
			].sort()
		);
		expect(designerKindForItemType("Hud Title")?.id).toBe("hud-title");
		expect(designerKindForItemType("Others")).toBeNull();
	});

	test("a look of the website is told by its function", () => {
		for (const kind of DESIGNER_KINDS) {
			if (!kind.piece) {
				continue;
			}
			const look = idOfPiece(PIECE_START[kind.piece], true);
			const fn = designFunction(kind, { look });
			expect(fn).toBe(`Site_Flair:${look}`);
			expect(fn.length).toBeLessThanOrEqual(ITEM_FUNCTION_MAX_LENGTH);
			expect(designerKindForItemType(kind.itemType, fn)?.id).toBe(kind.id);
			expect(designerKindForItemType("Weapon", fn)).toBeNull();
		}
		// A hat of the normal form has no designer.
		expect(designerKindForItemType("Site Look")).toBeNull();
		expect(designerKindForItemType("Site Look", "")).toBeNull();
		expect(
			designerKindForItemType("Site Look", "Site_Flair:hat-party")
		).toBeNull();
	});

	test("every sound kind has its limits and a slot; text kinds have a rule", () => {
		const sounds = DESIGNER_KINDS.filter(isSoundKind);
		expect(sounds.map((k) => [k.id, k.maxSeconds, k.slot])).toEqual([
			["battle-call", 5, 6],
			["death-cry", 4, 15],
			["medic-cry", 3, 7],
			["mention-sound", 3, 107],
			["taunt-reaction", 6, 8],
			["ubercharge-reaction", 10, 9],
			["charge-reaction", 4, 23],
			["rem", 20, 24],
			["dispenser-theme", 30, 22],
			["spawn-music", 30, 78],
			["upgrade-music", 30, 81],
		]);
		for (const kind of sounds) {
			expect(kind.limitReason).toBeTruthy();
			expect(kind.minSeconds).toBeGreaterThan(0);
		}
		// The game's text item types, in its order, on its loadout slots.
		const texts = DESIGNER_KINDS.filter(isTextKind);
		expect(texts.map((k) => [k.itemType, k.text?.maxLength, k.slot])).toEqual([
			["Prefix Divider", 3, 61],
			["Hud Title", 24, 62],
			["Join Message", 64, 63],
			["Join Team Message", 64, 64],
			["Leave Message", 64, 65],
			["Death Card", 80, 66],
			["Spectator Tag", 10, 67],
			["Dead Tag", 10, 68],
			["Chat Bubble", 32, 69],
			["Gravestone Message", 64, 80],
		]);
	});

	test("the longest clip fits the upload cap at its sample rate", () => {
		expect(SOUND_MAX_SECONDS).toBe(30);
		expect(outputSampleRate(10)).toBe(44_100);
		expect(outputSampleRate(10.01)).toBe(22_050);
		for (const kind of DESIGNER_KINDS.filter(isSoundKind)) {
			const seconds = (kind.maxSeconds ?? 0) + SOUND_TOLERANCE_MS / 1000;
			const samples = Math.ceil(
				seconds * outputSampleRate(kind.maxSeconds ?? 0)
			);
			expect(wavByteLength(samples)).toBeLessThanOrEqual(
				AUDIO_UPLOAD_MAX_BYTES
			);
		}
		expect(AUDIO_UPLOAD_BODY_LIMIT).toBeGreaterThan(AUDIO_UPLOAD_MAX_BYTES);
		expect(AUDIO_UPLOAD_BODY_LIMIT).toBeLessThan(2 * 1024 * 1024);
	});
});

describe("designFunction: one format per kind", () => {
	test("colours", () => {
		expect(designFunction(designerKind("name-tag"), { color: "ff0000" })).toBe(
			"ff0000"
		);
		expect(designFunction(designerKind("chat-dye"), { color: "00ff00" })).toBe(
			"00ff00"
		);
		// RED first: the order the game reads.
		expect(
			designFunction(designerKind("name-dye"), {
				dyeBlu: "5885a2",
				dyeRed: "b8383b",
			})
		).toBe("b8383b,5885a2");
	});

	test("the text kinds: the game's #RRGGBB|<text>", () => {
		const cases: [Parameters<typeof designerKind>[0], string][] = [
			["prefix-divider", "»"],
			["prefix-divider", "|"],
			["hud-title", "Rocket Man"],
			["join-message", "{name} is here"],
			["leave-message", "{name} is gone"],
			["join-team-message", "{name} joins {team}"],
			["death-card", "Nice shot."],
			["spectator-tag", "GHOST"],
			["dead-tag", "RIP"],
			["chat-bubble", "Need a dispenser here!"],
			["gravestone-message", "Worth it."],
		];
		for (const [id, text] of cases) {
			const kind = designerKind(id);
			const fn = designFunction(kind, { color: "ffd700", text });
			expect(fn).toBe(`#FFD700|${text}`);
			// The game reads it back as the same colour and text.
			expect(kind.text && parseEffectFunction(kind.text, fn)).toEqual({
				ok: true,
				value: { color: "#FFD700", text },
			});
		}
	});

	test("titles: one colour in upper case, or the gradient spec", () => {
		expect(designFunction(designerKind("title"), { color: "4bdeff" })).toBe(
			"4BDEFF"
		);
		expect(
			designFunction(designerKind("title"), {
				color: "9effef",
				gradient: "sweep 7 9EFFEF D1FFD6",
			})
		).toBe("sweep 7 9EFFEF D1FFD6");
		expect(
			designFunction(designerKind("building-title"), { color: "ffd700" })
		).toBe("FFD700");
	});

	test("paint cans: a colour or a gradient; a death ragdoll: its look", () => {
		const can = designerKind("paint-can");
		expect(designFunction(can, { color: "4fe3d0" })).toBe("4FE3D0");
		expect(designFunction(can, { gradient: "pulse 5 FF7AC8 8AD8FF" })).toBe(
			"pulse 5 FF7AC8 8AD8FF"
		);
		expect(designFunction(designerKind("death-ragdoll"), { look: "Ice" })).toBe(
			"Ice"
		);
	});

	test("sounds, and the loop seconds of looped music", () => {
		const name = soundFunctionName(
			"Victory Fanfare!",
			"65f0aa11bb22cc33dd44ee55"
		);
		expect(name).toBe("ws_victory_fanfare_44ee55");
		expect(designFunction(designerKind("rem"), { soundName: name })).toBe(name);
		expect(
			designFunction(designerKind("dispenser-theme"), {
				durationMs: 12_480,
				soundName: name,
			})
		).toBe(`${name},12.48`);
		for (const id of ["spawn-music", "upgrade-music"] as const) {
			expect(
				designFunction(designerKind(id), { durationMs: 8000, soundName: name })
			).toBe(`${name},8.00`);
		}
		expect(designFunction(designerKind("battle-call"), {})).toBe("");
		expect(gameSoundFile(designerKind("rem"), name)).toEqual({
			fileName: `${name}.mp3`,
			folder: "Titan2.1/Content/Items/24/",
		});
	});

	test("a sound's name is safe for the game, whatever the item is called", () => {
		for (const itemName of [
			"1425",
			"../../etc/passwd",
			"Crème Brûlée 🎵",
			"   ",
			"x".repeat(300),
			"名前",
		]) {
			const name = soundFunctionName(itemName, "65f0aa11bb22cc33dd44ee55");
			expect(name).toMatch(SAFE_SOUND_NAME);
			expect(name.length).toBeLessThanOrEqual(64);
			// Never a number: the taunt code reads 1425 to 1427 as the disco items.
			expect(Number.parseInt(name, 10)).toBeNaN();
		}
		expect(soundFunctionName("Crème Brûlée", "abcdef")).toBe(
			"ws_creme_brulee_abcdef"
		);
	});
});
