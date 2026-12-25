import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * The arcade layout is on every arcade page. A value from
 * @hype/contracts/arcade-play brings zod (32 kB gz) along; the amounts and
 * daily caps are in arcade-play-rules, types cost nothing.
 */
const CODE = /(?<!\.test)\.tsx?$/;
const VALUE_IMPORT =
	/^import\s(?!type\s)[^;]*?from\s+"@hype\/contracts\/arcade-play";/m;

test("the arcade takes only types from the zod side of arcade-play", () => {
	const heavy = readdirSync(import.meta.dir, { recursive: true })
		.map((file) => String(file).replaceAll("\\", "/"))
		.filter((file) => CODE.test(file))
		.filter((file) =>
			VALUE_IMPORT.test(readFileSync(join(import.meta.dir, file), "utf8"))
		);
	expect(heavy).toEqual([]);
});
