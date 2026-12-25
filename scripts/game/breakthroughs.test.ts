// Breakthroughs (#150): source pins that keep titan-economy in step with
// BREAKTHROUGHS of @hype/game-contract. The game gets the goals from the
// bootstrap; until then it counts against the defaults in pure.sp.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BREAKTHROUGHS } from "../../packages/game-contract/src";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

describe("breakthroughs in titan-economy", () => {
	test("the ids and default goals are those of the contract, in its order", () => {
		const pure = read("titan-economy/pure.sp");
		const ids = BREAKTHROUGHS.map(({ id }) => `"${id}"`).join(", ");
		const goals = BREAKTHROUGHS.map(({ goal }) => goal).join(", ");
		const mvmGoals = BREAKTHROUGHS.map(({ mvmGoal }) => mvmGoal).join(", ");
		expect(pure).toContain(
			`g_sBreakthroughIds[Breakthrough_Count][] = { ${ids} };`
		);
		expect(pure).toContain(
			`g_iBreakthroughGoals[Breakthrough_Count] = { ${goals} };`
		);
		expect(pure).toContain(
			`g_iBreakthroughMvmGoals[Breakthrough_Count] = { ${mvmGoals} };`
		);
	});

	test("idle servers, AFK players and autoplay reach nothing", () => {
		const source = read("titan-economy/breakthroughs.sp");
		expect(source).toContain("if (Gamemode_IsFarm() ||");
		expect(source).toContain(
			"&& !Gamemode_IsIdle(client) && !TitanAutoplay_Is(client);"
		);
	});
});
