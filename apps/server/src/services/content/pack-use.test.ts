// Which mode packs a map uses (#1442, no database). The packs that hold maps are
// covered by services/game/players-chat/launcher.test.ts.
//   cd apps/server && bun test src/services/content/pack-use.test.ts
import { describe, expect, test } from "bun:test";

import { MODE_PACKS } from "./mode-packs";
import { modeUsesPack } from "./pack-use";

describe("modeUsesPack", () => {
	test("a mode pack counts on the maps of its mode only", () => {
		expect(modeUsesPack("mode-mvm", "mvm_decoy")).toBe(true);
		expect(modeUsesPack("mode-mvm", "pl_upward")).toBe(false);
		expect(modeUsesPack("mode-surf", "surf_utopia_v3")).toBe(true);
		expect(modeUsesPack("mode-surf", "jump_beef")).toBe(false);
		expect(modeUsesPack("mode-jump", "bhop_monster_jam")).toBe(true);
	});

	test("the bosses are used on both kinds of boss maps", () => {
		expect(modeUsesPack("mode-ff2", "vsh_dust_showdown")).toBe(true);
		expect(modeUsesPack("mode-ff2", "ff2_arena")).toBe(true);
		expect(modeUsesPack("mode-ff2", "ctf_2fort")).toBe(false);
	});

	test("a pack without a rule counts on every map", () => {
		expect(modeUsesPack("core", "ctf_2fort")).toBe(true);
		expect(modeUsesPack("new-pack", "ctf_2fort")).toBe(true);
	});

	test("every mode pack names its maps", () => {
		const everywhere = MODE_PACKS.filter((pack) =>
			modeUsesPack(pack.key, "no_mode_has_this_prefix")
		);
		expect(everywhere.map((pack) => pack.key)).toEqual([]);
	});
});
