// Our build of Attack on Teufort (#2204): the pinned release's own source with
// one patch, built the same way by CI and setup.sh. Source pins; the build
// itself is a step of game.yml. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SHA256 = /^AOT_SHA256=[0-9a-f]{64}$/mu;
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");

const setup = read("game/server/setup-addons.sh");
const pin = read("game/server/plugins/aot/pin.env");
const patch = read("game/server/plugins/aot/reach-steps.patch");

describe("Attack on Teufort build (#2204)", () => {
	test("the walk takes small steps, one each frame", () => {
		expect(patch).toContain("\n-#define AOT_REACH_AREAS 400\n");
		expect(patch).toContain("\n+#define AOT_REACH_AREAS 30\n");
		expect(patch).toContain("\n+        StepAotReach();\n");
	});

	test("the release is pinned in one place", () => {
		// 1.5.7 and later: players crashed on connect (AttackonTeufort/AOT#94).
		expect(pin).toContain("/releases/download/v1.5.6/aot-1.5.6.zip\n");
		expect(pin).toMatch(SHA256);
		expect(setup).not.toContain("AttackonTeufort/AOT/releases");
		expect(setup).toContain("server/plugins/aot/pin.env");
	});

	test("setup.sh installs the build and CI compiles it", () => {
		const build = setup.indexOf('"$G/scripts/compile-aot.sh"');
		const install = setup.indexOf(
			'tf2_install "$a/addons/sourcemod/plugins/aot.smx" "$SM/plugins/"'
		);
		expect(build).toBeGreaterThan(0);
		expect(install).toBeGreaterThan(build);
		expect(read(".github/workflows/game.yml")).toContain(
			"game/scripts/compile-aot.sh"
		);
	});
});
