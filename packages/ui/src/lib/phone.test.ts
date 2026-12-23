/// <reference types="bun" />
// The phone layout and the drawers change at one width (#1788): between two
// widths the phone bar showed while its bell opened a floating box.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PHONE_QUERY, PHONE_WIDTH } from "./phone";

const ROOT = join(import.meta.dir, "../../../..");
const WIDTHS = /@media \((?:min|max)-width: [^)]*\)/g;
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("the phone width", () => {
	test("is Tailwind's md", () => {
		expect(PHONE_WIDTH).toBe(768);
		expect(PHONE_QUERY).toBe("(max-width: 767.98px)");
	});

	test("the drawer styles change at it and at no other width", () => {
		const allowed = [
			`@media ${PHONE_QUERY}`,
			`@media (min-width: ${PHONE_WIDTH}px)`,
		];
		for (const file of ["drawer-phone.css", "menu-phone.css"]) {
			const widths = read(`packages/ui/src/styles/${file}`).match(WIDTHS) ?? [];
			expect(widths.length).toBeGreaterThan(0);
			for (const width of widths) {
				expect(allowed).toContain(width);
			}
		}
	});

	test("the drawer's handle and close button change with it", () => {
		const grip = read("packages/ui/src/components/drawer-grip.tsx");
		expect(grip).toContain(" md:hidden");
		const dialog = read("packages/ui/src/components/dialog.tsx");
		expect(dialog).toContain('drawer && "max-md:hidden"');
	});
});
