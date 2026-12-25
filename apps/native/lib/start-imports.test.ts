/// <reference types="bun" />
// Metro puts everything a package's root file names into the app, and runs it
// at start when the root layout imports it (#1459). One part of a package
// comes from that part's own file.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SOURCE = /(?<!\.test)\.tsx?$/;

/** `heroui-native` runs every component; `@expo/vector-icons` ships 19 icon fonts. */
const WHOLE_PACKAGE = /from "(?:heroui-native|@expo\/vector-icons)"/;
/** Reads like `import { X } from`; `import type` leaves nothing in the app. */
const PUSH_SCHEMAS = /import (?!type )[^;]*from "@hype\/contracts\/push"/;

const sources = ["app", "components", "hooks", "lib"].flatMap((folder) =>
	readdirSync(join(ROOT, folder), { encoding: "utf8", recursive: true })
		.filter((path) => SOURCE.test(path))
		.map((path) => join(folder, path))
);
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("what the app loads", () => {
	test("no file imports all of heroui-native or every icon set", () => {
		expect(sources.length).toBeGreaterThan(0);
		expect(sources.filter((path) => WHOLE_PACKAGE.test(read(path)))).toEqual(
			[]
		);
	});

	test("the push setup, which runs at start, does not load the contract's schemas", () => {
		expect(read("lib/push.ts")).not.toMatch(PUSH_SCHEMAS);
	});
});
