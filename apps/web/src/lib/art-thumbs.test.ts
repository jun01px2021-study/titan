import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { itemThumbSrc, PAINTED_THUMB_PREFIX } from "@/lib/art-src";

// Shop tiles draw every painted picture from public/art/items-256 (#475), so
// each one in public/art/items needs its 256px copy there (scripts/item-art
// writes both), and no copy outlives its picture.
const PUBLIC = join(import.meta.dir, "../../public");
const webp = (dir: string) =>
	readdirSync(join(PUBLIC, dir))
		.filter((f) => f.endsWith(".webp"))
		.sort();

describe("painted shop picture thumbs", () => {
	test("every picture in art/items has its 256px copy and no more", () => {
		const pictures = webp("art/items");
		expect(pictures.length).toBeGreaterThan(0);
		expect(webp("art/items-256")).toEqual(pictures);
		for (const file of pictures) {
			expect(itemThumbSrc(`/art/items/${file}`)).toBe(
				`${PAINTED_THUMB_PREFIX}${file}`
			);
		}
	});
});
