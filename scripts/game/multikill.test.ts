// Multi-kill bonus XP (#348): source pins that keep titan-economy/multikill.sp in
// step with `ECONOMY_XP_BASE` of @hype/game-contract, and its call on the one kill
// branch that pays for a human. The streak rule itself runs inside SourceMod
// (tests/test-titan-economy.sp). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ECONOMY_XP_BASE } from "../../packages/game-contract/src";

const ECONOMY = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting/titan-economy"
);
const read = (file: string) =>
	readFileSync(join(ECONOMY, file), "utf8").replaceAll("\r\n", "\n");

describe("multi-kill bonus XP in the plugin", () => {
	test("the plugin sends the contract's reasons and base XP", () => {
		const source = read("multikill.sp");
		const { doubleKill, quadKill, tripleKill } = ECONOMY_XP_BASE;
		expect(source).toContain('{ "doubleKill", "tripleKill", "quadKill" };');
		const xp = [doubleKill, tripleKill, quadKill].map((n) => n.toFixed(1));
		expect(source).toContain(`{ ${xp.join(", ")} };`);
	});

	test("only a kill on a human that pays kill XP counts", () => {
		const progression = read("progression.sp");
		expect(progression.split("MultiKill_OnKill(")).toHaveLength(2);
		expect(progression).toContain(
			"else if (!botVictim)\n\t{\n\t\tMultiKill_OnKill(attacker, victim, afkVictim);\n"
		);
	});
});
