import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * On the page an amount is the currency's icon and the number, with the name
 * in the tooltip: `CurrencyAmount`, or `CurrencyText` for a whole sentence.
 * Never the number with "gems" or "credits" written behind it.
 */
const ROOT = join(import.meta.dir, "../../../..");
/* Not `${n} gems` in a string: toasts and dialogs draw the icon themselves. */
const WRITTEN_OUT =
	/(?:(?<!\$\{[^{}]*)\}|<\/[\w.]+>|\/>)(?: |\{" "\}\s+)(?:gems?|lucky coins?|credits?)\b(?!=)/;
/** `Credits` draws its own coin. */
const TWO_COINS =
	/<(?:CreditsIcon\b[^>]*|CurrencyIcon\b[^>]*currency="credits"[^>]*)\/>\s*<Credits\b/;
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
/** Credits here are the money of a Mann vs. Machine mission, not ours. */
const MISSION_MONEY = "apps/web/src/components/mvm/";

const writtenOut = (code: string) =>
	WRITTEN_OUT.test(code.replace(COMMENT, ""));

/** Every page and component of the sites and the launcher. */
const pages = () =>
	["apps/web/src", "packages/site/src", "apps/desktop/src"].flatMap((dir) =>
		readdirSync(join(ROOT, dir), { recursive: true })
			.map((file) => join(dir, String(file)).replaceAll("\\", "/"))
			.filter(
				(file) =>
					file.endsWith(".tsx") &&
					!file.includes(".test.") &&
					!file.startsWith(MISSION_MONEY)
			)
	);

describe("currency amounts", () => {
	test("no page writes the currency's name behind the number", () => {
		const files = pages();
		const found = files.filter((file) =>
			writtenOut(readFileSync(join(ROOT, file), "utf8"))
		);
		expect(files.length).toBeGreaterThan(500);
		expect(found).toEqual([]);
	});

	test("no coin stands beside credits that draw their own", () => {
		expect(TWO_COINS.test("<CreditsIcon />\n\t<Credits cents={5} />")).toBe(
			true
		);
		expect(
			pages().filter((file) =>
				TWO_COINS.test(readFileSync(join(ROOT, file), "utf8"))
			)
		).toEqual([]);
	});

	test("the check sees a written out amount, and only that", () => {
		expect(writtenOut("<p>{price} gems</p>")).toBe(true);
		expect(writtenOut("<Num value={3} /> credits left")).toBe(true);
		expect(writtenOut('<b>{n}</b>{" "}\n\t\t\tlucky coins')).toBe(true);
		expect(writtenOut("<Price at={day} gems={gems} />")).toBe(false);
		// biome-ignore lint/suspicious/noTemplateCurlyInString: code to look at
		expect(writtenOut("toast(`Paid ${n} gems`)")).toBe(false);
	});
});
