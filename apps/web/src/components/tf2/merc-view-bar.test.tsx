/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { MercViewBar, type PosterTaunt } from "./merc-view-bar";
import { type MercView, mercLight } from "./use-merc-view";

const nothing = () => undefined;

const VIEW: MercView = {
	closeUp: false,
	light: "dusk",
	setCloseUp: nothing,
	setLight: nothing,
};

const BUTTON = /<button([^>]*)>(.*?)<\/button>/g;
const TAG = /<[^>]*>/g;

/** Each button's words, and whether it is pressed. */
function buttons(taunt?: PosterTaunt, view = VIEW) {
	const html = renderToStaticMarkup(<MercViewBar taunt={taunt} view={view} />);
	return [...html.matchAll(BUTTON)].map(([, attributes = "", inside = ""]) => ({
		pressed: attributes.includes('aria-pressed="true"'),
		words: inside.replace(TAG, ""),
	}));
}

describe("merc view bar", () => {
	test("offers the close-up and the lights, with the ones that are on", () => {
		expect(buttons()).toEqual([
			{ pressed: false, words: "Close-up" },
			{ pressed: false, words: "Studio" },
			{ pressed: false, words: "Noon" },
			{ pressed: true, words: "Dusk" },
			{ pressed: false, words: "Spotlight" },
		]);
		expect(buttons(undefined, { ...VIEW, closeUp: true })[0]?.pressed).toBe(
			true
		);
	});

	test("the taunt is played and stopped by name", () => {
		const taunt = { name: "Taunt: Conga", onPlaying: nothing };
		expect(buttons({ ...taunt, playing: false })[0]?.words).toBe("Play Conga");
		expect(buttons({ ...taunt, playing: true })[0]?.words).toBe("Stop Conga");
	});

	test("an unknown stored light is Studio", () => {
		expect(mercLight(null)).toBe("studio");
		expect(mercLight("map")).toBe("studio");
		expect(mercLight("spot")).toBe("spot");
	});
});
