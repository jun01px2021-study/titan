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

// A shorter drawer over a taller one showed two handles and two close buttons
// (#1867). Base UI marks a window that has another one open over it.
describe("a drawer with another one open over it", () => {
	const COVERED = "[data-nested-dialog-open]";
	const WINDOWS = {
		"alert-dialog.tsx": "drawer-on-phone",
		"bottom-sheet.tsx": "bottom-sheet",
		"dialog.tsx": "drawer-on-phone",
		"sheet.tsx": "motion-sheet",
	};
	const css = read("packages/ui/src/styles/drawer-phone.css");

	test("is out of sight, on a phone only", () => {
		const phone = css.slice(
			css.indexOf(`@media ${PHONE_QUERY}`),
			css.indexOf(`@media (min-width: ${PHONE_WIDTH}px)`)
		);
		for (const name of new Set(Object.values(WINDOWS))) {
			expect(phone).toContain(`.${name}${COVERED}`);
		}
		expect(css.split(COVERED).length).toBe(phone.split(COVERED).length);
	});

	test("every window has the class", () => {
		for (const [file, name] of Object.entries(WINDOWS)) {
			const source = read(`packages/ui/src/components/${file}`);
			expect(source).toMatch(new RegExp(`["\\s]${name}["\\s]`));
		}
	});

	// Base UI leaves out the backdrop of a window over another one. On desktop
	// both show, so a dialog and an alert draw theirs; a phone hides it again.
	test("a second backdrop is for desktop only", () => {
		for (const [file, name] of Object.entries(WINDOWS)) {
			const source = read(`packages/ui/src/components/${file}`);
			expect(source.includes("forceRender")).toBe(name === "drawer-on-phone");
		}
		expect(css).toContain(
			".motion-backdrop:has(~ .drawer-on-phone[data-nested])"
		);
	});
});
