import { describe, expect, test } from "bun:test";
import { findElement, findScreen } from "@hype/tf-hud";
import type { PanelDefaults } from "@hype/tf-hud/server";

import { elementFrame } from "@/lib/tf2/hud/geometry";

const WIDE = 16 / 9;

/** matchmakingdashboard.res and mainmenuoverride.res, only the panels measured here. */
const MENU: Readonly<Record<string, PanelDefaults>> = {
	footer: { tall: "60", wide: "f0", xpos: "0", ypos: "420" },
	play: { tall: "f6", wide: "115", xpos: "rs1-31", ypos: "0" },
	topBar: { tall: "35", wide: "f0", xpos: "cs-0.5", ypos: "0" },
};

function menuFrame(id: string) {
	const def = findElement("menu", id);
	if (!def) {
		throw new Error(`no menu element ${id}`);
	}
	return elementFrame(findScreen("menu"), def, WIDE, ({ id: key }) => ({
		defaults: MENU[key],
		placement: undefined,
	}));
}

describe("where a panel sits on the screen", () => {
	test("the matchmaking bar starts 5 above the screen, as its window does", () => {
		expect(menuFrame("topBar")).toMatchObject({ left: 0, tall: 35, top: -5 });
	});

	test("the bar's buttons move with it", () => {
		const play = menuFrame("play");
		expect(play).toMatchObject({ tall: 29, top: -5, wide: 115 });
		expect(play.left + play.wide).toBeCloseTo(480 * WIDE - 31, 0);
	});

	test("the rest of the menu is placed on the screen itself", () => {
		expect(menuFrame("footer")).toMatchObject({ left: 0, tall: 60, top: 420 });
	});
});
