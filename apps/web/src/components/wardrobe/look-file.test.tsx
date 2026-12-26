import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { tf2Wardrobe } from "@hype/contracts/wardrobe-tf2";
import { renderToStaticMarkup } from "react-dom/server";

import { LookFile } from "./look-file";

const FILES = join(import.meta.dir, "../../../public/art/looks");

describe("the picture file of a drawn pose", () => {
	test("a pose shows its still, an effect none", () => {
		expect(
			renderToStaticMarkup(<LookFile id="stance-stand_item1-heavy" />)
		).toContain('src="/art/looks/stance-stand_item1-heavy.webp"');
		expect(renderToStaticMarkup(<LookFile id="unusual-34" />)).not.toContain(
			"<img"
		);
	});

	test("every file is named after a pose or taunt of TF2", () => {
		const files = readdirSync(FILES);
		expect(files).toContain("stance-menu_idle.webp");
		for (const file of files) {
			expect(tf2Wardrobe(file.replace(".webp", ""))).not.toBeNull();
		}
	});
});
