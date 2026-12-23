// A rule can ask for critical hits (`crit`), also for damage to an MvM tank
// (#1773): titan-law passes on what TF2's npc_hurt event says of the hit.
// `bun run game:test`.
import { expect, test } from "bun:test";

import { source } from "./sent-law-codes";

/** The body of one plugin function. */
function bodyOf(file: string, head: string): string {
	const text = source(file).replaceAll("\r\n", "\n");
	const start = text.indexOf(head);
	expect(start).toBeGreaterThan(-1);
	return text.slice(start, text.indexOf("\n}", start));
}

test("tank damage says whether the hit was critical", () => {
	const body = bodyOf("titan-law/mvm.sp", "public void MvM_TankHurt(");
	const begin = body.indexOf(
		'Weapon_BeginTankHit(attacker, event.GetBool("crit"));'
	);
	const fire = body.indexOf("Law_Fire(attacker, 0, LAW_DAMAGE_TANK, damage);");
	const end = body.indexOf("Weapon_EndEvent();");
	expect(begin).toBeGreaterThan(-1);
	expect(fire).toBeGreaterThan(begin);
	expect(end).toBeGreaterThan(fire);
});

test("a tank hit keeps its crit, and the held weapon counts", () => {
	const body = bodyOf("titan-law/weapon.sp", "void Weapon_BeginTankHit(");
	expect(body).toContain("s_Event.attacker = attacker;");
	expect(body).toContain("s_Event.crit = crit;");
	expect(body).toContain("s_Event.known = false;");
});
