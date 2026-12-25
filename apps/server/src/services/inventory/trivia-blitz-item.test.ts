// Trivia Blitz (#1246): on sale once, as an in-game effect with its own id,
// with questions the plugin can read.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SERVER_SIDE_CONSUMABLES } from "@hype/game-contract";
import { deliverableItems, HOT_POTATO, RELEASED_ITEMS } from "./released-items";
import { TRIVIA_BLITZ, TRIVIA_BLITZ_ID } from "./trivia-blitz-item";

const LINE = /^\t"(?<line>[^"\\\n]+)",?$/gm;
const TYPEABLE = /[a-z0-9]/i;

const QUESTION_ID = /^[a-z0-9]{1,31}$/;

describe("the Trivia Blitz (#1246)", () => {
	test("is listed once, as an in-game effect priced with the Hot Potato", () => {
		expect(TRIVIA_BLITZ_ID).toBe(4112);
		expect(
			RELEASED_ITEMS.filter((i) => i.legacyId === TRIVIA_BLITZ_ID)
		).toEqual([TRIVIA_BLITZ]);
		expect(deliverableItems()).toContain(TRIVIA_BLITZ);
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		expect(serverSide).not.toContain(TRIVIA_BLITZ.function);
		expect(TRIVIA_BLITZ.price).toBe(HOT_POTATO.price);
	});

	test("has about a hundred questions that fit the plugin's buffers", () => {
		const text = readFileSync(
			new URL(
				"../../../../../game/tf/addons/sourcemod/scripting/titan-consumables/trivia_questions.sp",
				import.meta.url
			),
			"utf8"
		).replaceAll("\r\n", "\n");
		const questions = [...text.matchAll(LINE)].map((m) => {
			const [id = "", q = "", ...spellings] = (m.groups?.line ?? "").split("|");
			return { id, q, spellings };
		});
		expect(questions.length).toBeGreaterThanOrEqual(100);
		expect(questions.length).toBe(text.split('\n\t"').length - 1);
		expect(new Set(questions.map((i) => i.id)).size).toBe(questions.length);
		for (const { id, q, spellings } of questions) {
			// trivia.sp: one chat line, TRIVIA_ID_LEN, TRIVIA_MAX_ANSWERS, TRIVIA_ANSWER_LEN
			expect(q.length).toBeGreaterThan(10);
			expect(Buffer.byteLength(q)).toBeLessThanOrEqual(110);
			expect(id).toMatch(QUESTION_ID);
			expect(spellings.length).toBeGreaterThan(0);
			expect(spellings.length).toBeLessThanOrEqual(10);
			for (const spelling of spellings) {
				expect(spelling).toMatch(TYPEABLE);
				expect(Buffer.byteLength(spelling)).toBeLessThan(64);
			}
		}
	});
});
