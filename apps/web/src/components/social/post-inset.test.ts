/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { POST_BLEED } from "./post-inset";

const DIALOG = "../site/route-dialog/";
const BAR =
	"../../../../../packages/site/src/components/composer/composer-context.tsx";

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), "utf8");

describe("the post dialog's side inset (#1519)", () => {
	test("the dialog insets all it shows, in one place", () => {
		const dialog = read(`${DIALOG}dialog.tsx`);
		expect(dialog).toContain("[--dialog-inset:1rem]");
		expect(dialog.split("px-(--dialog-inset)")).toHaveLength(3);
		expect(dialog).toContain("**:data-page:px-0");
		expect(read(`${DIALOG}shapes.tsx`)).not.toContain("px-");
	});

	test("the reply box stays under the last comment (#1221)", () => {
		// The dialog's own padding already holds it off the bottom edge.
		expect(read(`${DIALOG}dialog.tsx`)).toContain("[--composer-bottom:0rem]");
		expect(read(BAR)).toContain("md:bottom-[var(--composer-bottom,1rem)]");
	});

	test("the parts only reach out where the dialog says so", () => {
		expect(POST_BLEED.split("(--post-bleed,0px)")).toHaveLength(3);
		for (const path of ["./post-detail.tsx", "./reply-detail.tsx"]) {
			expect(read(path)).toContain("POST_BLEED");
		}
	});

	test("the dialog widens where the Insights get their column", () => {
		expect(read(`${DIALOG}looks.tsx`)).toContain(
			"xl:has-data-post-wide:max-w-5xl"
		);
		expect(read(`${ACTIVITY}[id]/page.tsx`)).toContain("data-post-wide");
		expect(read("./post-detail.tsx")).toContain("xl:grid-cols-[");
	});
});

const ACTIVITY = "../../app/(site)/activity/";
const THREAD = "../../app/(site)/forum/thread/[id]/";

describe("one side edge and one gap on the pages (#1221)", () => {
	test("each page takes back the side padding of its rows", () => {
		for (const path of [
			`${ACTIVITY}[id]/page.tsx`,
			`${ACTIVITY}reply/[id]/page.tsx`,
			`${THREAD}reply/[replyId]/page.tsx`,
		]) {
			expect(read(path)).toContain("[--post-bleed:1rem]");
		}
		expect(read("../forum/reply-page.tsx")).toContain("POST_BLEED");
	});

	test("the reply box ends the column of the comments, not the page", () => {
		// Around two columns it would come after the longer one: far below the
		// comments next to the Insights or the related threads.
		for (const [path, column] of [
			["./post-detail.tsx", "<Comments"],
			[`${THREAD}page.tsx`, "<ThreadView"],
		] as const) {
			const source = read(path);
			const bar = source.indexOf("<ComposerRoot");
			const end = source.indexOf("</ComposerRoot>");
			expect(source.indexOf("280px]")).toBeLessThan(bar);
			expect(source.slice(bar, end)).toContain(column);
			expect(source.indexOf("<aside")).toBeGreaterThan(end);
		}
		expect(read(`${ACTIVITY}[id]/page.tsx`)).not.toContain("<ComposerRoot");
	});
});
