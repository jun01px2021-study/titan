/// <reference types="bun" />
// Which popovers have the Inspect button (#2037), and that nothing in 3D comes
// with the popover or its button.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { ItemPreviewCard } from "../preview/item-preview-card";
import { shownItem } from "../preview/preview-from";

const TAUNT = {
	description: "",
	function: "floss",
	itemId: "6b17c15cc0fdef37b62cd290",
	name: "Taunt: Floss",
	quality: "Unique",
	serial: null,
	type: "Taunt",
};

const card = (item: Partial<typeof TAUNT>) =>
	renderWithSwitches(
		<ItemPreviewCard item={shownItem({ ...TAUNT, ...item })} />,
		allSwitches(true)
	);

const INSPECT = "Inspect";
const STATIC_IMPORT_RE = /^import\s[^;]*?from\s+"([^"]+)";/gm;

const read = (file: string) =>
	readFileSync(new URL(file, import.meta.url), "utf8");

describe("the Inspect button of the item popover", () => {
	test("an item with a model has it", () => {
		expect(card({})).toContain(INSPECT);
	});

	test("a medal and a title have it", () => {
		expect(
			card({ function: "medal:career-2-1", name: "M", type: "Medal" })
		).toContain(INSPECT);
		expect(
			card({ function: "", name: "Title: The Brave", type: "Player Title" })
		).toContain(INSPECT);
	});

	test("an item that is only a picture has none", () => {
		expect(card({ function: "", name: "Chest", type: "Chest" })).not.toContain(
			INSPECT
		);
	});
});

describe("the 3D loads with the viewer only", () => {
	const imports = (file: string) =>
		[...read(file).matchAll(STATIC_IMPORT_RE)].map((m) => m[1] ?? "").join();

	test("the host loads the window as a chunk of its own", () => {
		expect(imports("./item-inspect-host.tsx")).not.toContain("window");
		expect(read("./item-inspect-host.tsx")).toContain(
			'import("./item-inspect-window")'
		);
	});

	test("the button brings no 3D", () => {
		for (const file of ["./item-inspect-button.tsx", "./inspect-store.ts"]) {
			for (const heavy of ["item-inspect-window", "medal-", "tf-stage"]) {
				expect(imports(file)).not.toContain(heavy);
			}
		}
	});
});
