/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { SleighHudLayer } from "./sleigh-hud";
import { newFlight } from "./sleigh-loop";
import { hudOf } from "./sleigh-text";
import type { SleighPlay } from "./use-sleigh";

const nothing = () => undefined;
const PLAY: SleighPlay = {
	flight: { current: null },
	hint: "steer",
	hud: null,
	leave: nothing,
	pause: nothing,
	paused: false,
	pop: null,
	result: null,
	screen: "flying",
	start: nothing,
	throwNow: nothing,
};
const HUD = hudOf(newFlight(2046).game);
const textOf = (play: Partial<SleighPlay>) =>
	renderToStaticMarkup(
		<SleighHudLayer hud={HUD} play={{ ...PLAY, ...play }} />
	);

describe("the words over a run", () => {
	const pop = { id: 1, text: "Speed boost", tone: "good" } as const;

	test("the hint is there while it is flown", () => {
		expect(textOf({})).toContain("Steer with the mouse");
	});

	test("nothing lies over the pause menu", () => {
		expect(textOf({ paused: true })).not.toContain("Steer with the mouse");
		expect(textOf({ paused: true, pop })).not.toContain("Speed boost");
		expect(textOf({ pop })).toContain("Speed boost");
	});
});
