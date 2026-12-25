import { describe, expect, test } from "bun:test";
import { GIF_API_ORIGIN } from "@hype/contracts/gifs";
import { getScriptNonceFromHeader } from "next/dist/server/app-render/get-script-nonce-from-header";

import { buildCsp } from "./csp";

/** The sources of one directive of a built policy. */
function sources(policy: string, directive: string): string[] {
	const line = policy
		.split("; ")
		.find((entry) => entry.startsWith(`${directive} `));
	return line ? line.split(" ").slice(1) : [];
}

describe("the page policy", () => {
	// three's GLTF loader fetches each model's packed textures from blob:
	// URLs. A merge dropped this once (73f24b668) and every TF2 merc on /sfm
	// and the /loadout builder drew white.
	test("lets the TF2 stage read textures packed in its models", () => {
		for (const dev of [false, true]) {
			expect(sources(buildCsp("nonce", { dev }), "connect-src")).toContain(
				"blob:"
			);
		}
	});

	// Every converted model is meshopt compressed, and three's decoder for it
	// is WebAssembly. Development allows eval, which hid the missing source:
	// on prod no merc loaded on /sfm and the /loadout builder.
	test("lets the 3D stages compile their model decoder, without eval", () => {
		for (const dev of [false, true]) {
			expect(sources(buildCsp("nonce", { dev }), "script-src")).toContain(
				"'wasm-unsafe-eval'"
			);
		}
		expect(sources(buildCsp("nonce"), "script-src")).not.toContain(
			"'unsafe-eval'"
		);
	});

	test("asks for https only where the site has it", () => {
		const upgrade = "upgrade-insecure-requests";
		expect(buildCsp("nonce")).toContain(upgrade);
		expect(buildCsp("nonce", { https: false })).not.toContain(upgrade);
	});

	test("lets the GIF picker ask its provider, and no other host of it", () => {
		const policy = buildCsp("nonce");
		expect(
			sources(policy, "connect-src").filter((source) =>
				source.includes("klipy")
			)
		).toEqual([GIF_API_ORIGIN]);
		// The GIFs themselves are pictures of a post, from any https host.
		expect(sources(policy, "img-src")).toContain("https:");
	});

	test("the game's join page runs its own inline script and no site file", () => {
		const policy = buildCsp("nonce", { ownScripts: false });
		expect(sources(policy, "script-src")).toEqual(["'none'"]);
		expect(sources(policy, "script-src-elem")).toEqual(["'nonce-nonce'"]);
		expect(sources(policy, "style-src")).toContain("'self'");
	});

	// Next gives every script file the nonce it reads from the policy, and then
	// the game's panel downloads all of them on each join.
	test("Next finds a nonce for its scripts, except on the join page", () => {
		expect(getScriptNonceFromHeader(buildCsp("nonce"))).toBe("nonce");
		expect(
			getScriptNonceFromHeader(buildCsp("nonce", { ownScripts: false }))
		).toBeUndefined();
	});

	test("plays a video the player picked, from the tab's own memory", () => {
		expect(sources(buildCsp("nonce"), "media-src")).toEqual([
			"'self'",
			"https:",
			"blob:",
		]);
	});

	test("keeps blob: out of scripts and frames", () => {
		const policy = buildCsp("nonce");
		expect(sources(policy, "script-src")).not.toContain("blob:");
		expect(sources(policy, "frame-src")).not.toContain("blob:");
		expect(sources(policy, "default-src")).toEqual(["'self'"]);
	});
});
