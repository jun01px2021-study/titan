// A rule can say whose building it was (real players only, titantf/titan#1607),
// so titan-law has to name the owner as the event's other player: a rule with a
// target never matches an event without one. `bun run game:test`.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(
	join(
		import.meta.dir,
		"../../game/tf/addons/sourcemod/scripting/titan-law/objective.sp"
	),
	"utf8"
);

test("a destroyed building names its owner to the rules", () => {
	expect(source).toContain(
		'int owner = GetClientOfUserId(event.GetInt("userid"));'
	);
	expect(source).toContain("Law_Fire(attacker, owner, code);");
	expect(source).toContain("Law_Fire(assister, owner, code);");
});

test("a sapped building names its owner to the rules", () => {
	expect(source).toContain(
		'int owner = GetClientOfUserId(event.GetInt("ownerid"));'
	);
	expect(source).toContain(", owner, LAW_SAP_BUILDING);");
});
