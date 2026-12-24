import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DRAWN_EFFECTS } from "@hype/contracts/drawn-effects";
import { CLASSIC_EFFECTS } from "@hype/contracts/wardrobe-tf2";
import { UNUSUAL_BY_TF_ID, UNUSUAL_EFFECT_IDS } from "@hype/tf-stage";
import { renderToStaticMarkup } from "react-dom/server";

import { PlayerAvatar } from "@/components/flair/player-avatar";
import { unusualStill } from "@/components/flair/unusual-art";

const PUBLIC = join(import.meta.dir, "../../../public");

const avatar = (unusual?: string) =>
	renderToStaticMarkup(
		<PlayerAvatar flair={{ frame: "frame-spy", unusual }}>
			<b>face</b>
		</PlayerAvatar>
	);

describe("a worn Unusual on an avatar (#1897)", () => {
	test("lies over the picture and under the frame", () => {
		const drawn = avatar("unusual-34");
		const at = ["<b>face", "/art/unusual/34.webp", "flair-frame"].map((part) =>
			drawn.indexOf(part)
		);
		expect(at.every((place) => place >= 0)).toBe(true);
		expect(at).toEqual([...at].sort((a, b) => a - b));
	});

	test("an effect sold before the full list has TF2's own picture", () => {
		for (const [id, effect] of Object.entries(CLASSIC_EFFECTS)) {
			expect(avatar(id)).toContain(unusualStill(effect));
			expect(existsSync(join(PUBLIC, unusualStill(effect)))).toBe(true);
		}
	});

	test("an effect we drew ourselves has its own picture", () => {
		const inTf2 = new Set<string>(Object.values(UNUSUAL_BY_TF_ID));
		expect(UNUSUAL_EFFECT_IDS.filter((id) => !inTf2.has(id)).sort()).toEqual([
			...DRAWN_EFFECTS,
		]);
		for (const name of DRAWN_EFFECTS) {
			expect(avatar(`unusual-${name}`)).toContain(unusualStill(name));
			expect(existsSync(join(PUBLIC, unusualStill(name)))).toBe(true);
		}
	});

	test("nothing worn, or an effect nobody has, draws nothing", () => {
		expect(avatar()).not.toContain("flair-unusual");
		expect(avatar("unusual-nothing")).not.toContain("flair-unusual");
	});
});
