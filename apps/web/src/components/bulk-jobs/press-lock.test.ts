/// <reference types="bun" />

import { expect, test } from "bun:test";

import { pressLock } from "./press-lock";

test("the second click of a double click asks for nothing", () => {
	const asked: number[] = [];
	const lock = pressLock();
	lock.press(() => asked.push(12));
	lock.press(() => asked.push(1));
	expect(asked).toEqual([12]);
});

test("the next press counts once the first is done", () => {
	const asked: number[] = [];
	const lock = pressLock();
	lock.press(() => asked.push(12));
	lock.done();
	lock.press(() => asked.push(1));
	expect(asked).toEqual([12, 1]);
});
