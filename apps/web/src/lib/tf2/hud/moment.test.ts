import { describe, expect, test } from "bun:test";
import { findScreen, type ScreenId } from "@hype/tf-hud";

import { staysUnder } from "@/lib/tf2/hud/moment";

const game = findScreen("game").elements.map(({ id }) => id);
const under = (screen: ScreenId) => game.filter((id) => staysUnder(screen, id));

describe("the game HUD under another screen", () => {
	test("the round's win panel covers a HUD that is all still there", () => {
		expect(under("winpanel")).toEqual(game);
	});

	test("Mann vs. Machine takes off the objectives and the match bar only", () => {
		const left = under("mvm");
		expect(game.filter((id) => !left.includes(id)).toSorted()).toEqual([
			"capture",
			"controlPoints",
			"flags",
			"kothTimer",
			"roundCounter",
			"teamStatus",
			"timer",
		]);
	});

	test("a spectator sees only who they watch", () => {
		expect(under("spectator")).toEqual(["spectatorTargetId"]);
	});

	test("the menus have no game under them", () => {
		expect(under("menu")).toEqual([]);
	});
});
