import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CLASSIC_EFFECTS } from "@hype/contracts/wardrobe-tf2";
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

	test("nothing worn, or an effect TF2 does not have, draws nothing", () => {
		expect(avatar()).not.toContain("flair-unusual");
		expect(avatar("unusual-nothing")).not.toContain("flair-unusual");
	});
});
