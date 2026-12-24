// A disguised Spy shows enemies the body skin of the player they copy
// (titan-cosmetics/disguise_model.sp, issue #1841). The plain body is hidden for
// that, which once made disguised Spies invisible (#109, #556): these tests keep
// the rules that stop it. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const read = (...path: string[]): string =>
	readFileSync(join(SCRIPTING, ...path), "utf8");
const MAIN = read("titan-cosmetics.sp");
const DISGUISE = read("titan-cosmetics", "disguise.sp");
const SKIN = read("titan-cosmetics", "disguise_skin.sp");
const MODEL = read("titan-cosmetics", "disguise_model.sp");
const HIDES = '"m_nRenderFX", SKIN_RENDERFX_HIDDEN)';
const COVERS = "DisguiseModel_Cover(spy);";

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("the body skin on a disguise (#1841)", () => {
	test("the plain body is hidden in one place, only when both bodies are there", () => {
		expect(MODEL.split(HIDES)).toHaveLength(2);
		expect(body(MODEL, "static void DisguiseModel_Cover(")).toContain(HIDES);
		expect(MODEL.split(COVERS)).toHaveLength(3);
		expect(body(MODEL, "public void Frame_DisguiseModel(")).toContain(
			"DisguiseModel_Can(spy) && DisguiseModel_Ready(spy)"
		);
		const draw = body(MODEL, "void DisguiseModel_Draw(");
		expect(draw.indexOf("if (DisguiseModel_Ready(spy))")).toBeLessThan(
			draw.indexOf(COVERS)
		);
		const ready = body(MODEL, "static bool DisguiseModel_Ready(");
		expect(ready).toContain("s_iForEnemies[spy]");
		expect(ready).toContain("s_iForFriends[spy]");
	});

	test("the plain body shows before ours go, and when one of ours is taken", () => {
		const hide = body(MODEL, "void DisguiseModel_Hide(");
		expect(hide.indexOf("DisguiseModel_ShowPlain(spy);")).toBeGreaterThan(0);
		expect(hide.indexOf("DisguiseModel_ShowPlain(spy);")).toBeLessThan(
			hide.indexOf("RemoveEntity(")
		);
		expect(body(MODEL, "void DisguiseModel_OnDestroyed(")).toContain(
			"DisguiseModel_ShowPlain(spy);"
		);
		expect(body(MAIN, "public void OnEntityDestroyed(")).toContain(
			"DisguiseModel_OnDestroyed(entity);"
		);
	});

	test("the end of a disguise, a cloak and the timer all reach it", () => {
		expect(body(DISGUISE, "public void Disguise_End(")).toContain(
			"DisguiseModel_End(spy);"
		);
		expect(body(DISGUISE, "void Disguise_Hide(")).toContain(
			"DisguiseModel_Hide(spy);"
		);
		const timer = body(DISGUISE, "public Action Timer_Disguise(");
		expect(timer).toContain("DisguiseModel_Draw(client);");
		expect(timer).toContain("DisguiseModel_Check(client);");
	});

	test("no skin on a disguise as Spy: the game draws nothing worn on one", () => {
		expect(body(MODEL, "static void DisguiseModel_Of(")).toContain(
			"cls == view_as<int>(TFClass_Spy)"
		);
	});

	test("the skin is not taken off as a stray item", () => {
		expect(body(SKIN, "static void DisguiseSkin_Dress(")).toContain(
			"DisguiseModel_Is(spy, entity)"
		);
	});
});
