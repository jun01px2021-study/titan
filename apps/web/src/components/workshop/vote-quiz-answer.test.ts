/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { movedAnswer, quizBody } from "./vote-quiz-answer";

describe("movedAnswer", () => {
	const rows = ["A", "B", "C"];

	test("stays on its option when another row is removed", () => {
		expect(movedAnswer(rows, ["B", "C"], 2)).toBe(1);
		expect(movedAnswer(rows, ["A", "B"], 0)).toBe(0);
	});

	test("is gone with its own row", () => {
		expect(movedAnswer(rows, ["A", "C"], 1)).toBeNull();
		expect(movedAnswer(rows, ["A", "B"], 2)).toBeNull();
	});

	test("does not move while typing or with a new row", () => {
		expect(movedAnswer(rows, ["A", "Bb", "C"], 1)).toBe(1);
		expect(movedAnswer(rows, [...rows, ""], 2)).toBe(2);
		expect(movedAnswer(rows, ["A"], null)).toBeNull();
	});
});

describe("quizBody", () => {
	test("counts without the empty rows the form leaves out", () => {
		expect(quizBody(["", "A", " ", "B"], { correct: 3, on: true })).toEqual({
			quiz: { correctOption: 1 },
		});
	});

	test("sends no answer when none is picked, so the stored one stays", () => {
		expect(quizBody(["A", "B"], { correct: null, on: true }, 500)).toEqual({
			quiz: { reward: 500 },
		});
		expect(quizBody(["A", ""], { correct: 1, on: true })).toEqual({ quiz: {} });
	});

	test("off means no quiz", () => {
		expect(quizBody(["A", "B"], { correct: 1, on: false }, 500)).toEqual({
			quiz: null,
		});
	});
});
