/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { POST_BLEED } from "./post-inset";

const MODAL = "../../app/(site)/@modal/(.)activity/[id]/";

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), "utf8");

describe("the post dialog's side inset (#1519)", () => {
	test("the dialog insets all it shows, in one place", () => {
		const dialog = read("./post-dialog.tsx");
		expect(dialog).toContain("[--post-inset:1rem]");
		expect(dialog.split("px-(--post-inset)")).toHaveLength(3);
		for (const path of [
			`${MODAL}loading.tsx`,
			`${MODAL}page.tsx`,
			"./post-view.tsx",
		]) {
			expect(read(path)).not.toContain("px-");
		}
	});

	test("the parts only reach out where the dialog says so", () => {
		expect(POST_BLEED.split("(--post-bleed,0px)")).toHaveLength(3);
		for (const path of ["./post-detail.tsx", "./reply-detail.tsx"]) {
			expect(read(path)).toContain("POST_BLEED");
		}
	});

	test("the dialog widens where the Insights get their column", () => {
		expect(read("./post-dialog.tsx")).toContain(
			"xl:has-data-post-wide:max-w-5xl"
		);
		expect(read("./post-view.tsx")).toContain("xl:mr-[");
		expect(read("./post-detail.tsx")).toContain("xl:grid-cols-[");
	});
});
