/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { launcherReleases } from "../../../../fumadocs/src/lib/launcher-notes";

const CONTENT = path.join(import.meta.dir, "../../../../fumadocs/content/docs");
const COMPONENTS = path.join(import.meta.dir, "../../components/docs/mdx.tsx");
const DOCKERFILE = path.join(import.meta.dir, "../../../Dockerfile");
const CODE = /^(\s*)(`{3,})[\s\S]*?^\s*\2|`[^`\n]+`/gm;
const TAG = /(?<!\\)<([A-Z]\w*)/g;
const MAP = /export const docsMdxComponents = \{([\s\S]*?)\n\}/;
const ENTRY = /^\t(\w+)[,:]/gm;

const drawn = new Set(
	[
		...(MAP.exec(readFileSync(COMPONENTS, "utf8"))?.[1] ?? "").matchAll(ENTRY),
	].map(([, name]) => name)
);

// The site draws its docs per visit, so a tag it does not know passes the
// build and breaks the page for the reader.
describe("the docs' tags on the site", () => {
	test("every tag in the content has a component", () => {
		const missing = readdirSync(CONTENT, { encoding: "utf8", recursive: true })
			.filter((file) => file.endsWith(".mdx"))
			.flatMap((file) => {
				const text = readFileSync(path.join(CONTENT, file), "utf8");
				return [...text.replace(CODE, "").matchAll(TAG)]
					.filter(([, name]) => !drawn.has(name))
					.map(([, name]) => `${file}: <${name}>`);
			});
		expect(drawn.size).toBeGreaterThan(10);
		expect(missing).toEqual([]);
	});

	test("the launcher's release notes are read from here and in the image", () => {
		expect(launcherReleases().length).toBeGreaterThan(30);
		expect(readFileSync(DOCKERFILE, "utf8")).toContain(
			"/repo/apps/desktop/release-notes /app/apps/desktop/release-notes"
		);
	});
});
