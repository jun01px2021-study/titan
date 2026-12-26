// The phrases of our SourceMod plugins (titantf/titan#2055, docs/game/TRANSLATIONS.md):
// a phrase that is missing, or that gets other values than its #format, stops the
// command that prints it, on the server and not in the build. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	type PhraseRules,
	type Phrases,
	readOtherFile,
	readPhraseFile,
} from "./phrase-files";
import { loadedFiles, readUses, stringDefines } from "./plugin-phrases";

const GAME = join(import.meta.dir, "..", "..", "game");
const SCRIPTING = join(GAME, "tf/addons/sourcemod/scripting");
const TRANSLATIONS = join(GAME, "tf/addons/sourcemod/translations");
const OWN_PLUGIN = /^titan-[a-z0-9-]+\.sp$/u;
const OWN_FILE = /^titan-[a-z0-9-]+\.phrases\.txt$/u;
const LANGUAGE = /^[a-z]{2,3}(?:_[a-z])?$/u;
const CHAT_BYTES = /^#define TITAN_CHAT_PRINT_BYTES (?<bytes>\d+)$/mu;
const COLOUR = /\{"(?<name>titan[a-z0-9]*)", "/gu;
/** A phrase name SourceMod gives: the target names of ProcessTargetString (common.phrases). */
const GIVEN = ["titan-saysounds/staff.sp:name"];

const read = (path: string) =>
	readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const names = (dir: string, pattern: RegExp) =>
	readdirSync(dir).filter((name) => pattern.test(name));

const includes = readdirSync(join(SCRIPTING, "include/titan"), {
	encoding: "utf8",
	recursive: true,
})
	.filter((name) => name.endsWith(".inc"))
	.map((name) => read(join(SCRIPTING, "include/titan", name)));

const rules: PhraseRules = {
	bytes: Number(
		CHAT_BYTES.exec(read(join(SCRIPTING, "include/titan/common/chat.inc")))
			?.groups?.bytes
	),
	colours: new Set(
		[
			...read(join(GAME, "server/plugins/titan-chattag.sp")).matchAll(COLOUR),
		].map((match) => match.groups?.name ?? "")
	),
};

/** A plugin's file and the files in its folder. */
function sourcesOf(plugin: string): Map<string, string> {
	const files = [`${plugin}.sp`];
	const folder = join(SCRIPTING, plugin);
	if (existsSync(folder)) {
		files.push(
			...readdirSync(folder, { encoding: "utf8", recursive: true })
				.filter((name) => name.endsWith(".sp"))
				.map((name) => `${plugin}/${name.replaceAll("\\", "/")}`)
		);
	}
	return new Map(files.map((file) => [file, read(join(SCRIPTING, file))]));
}

const english = (file: string) =>
	readPhraseFile(file, read(join(TRANSLATIONS, file)), rules);

describe("the phrases of our plugins", () => {
	const plugins = names(SCRIPTING, OWN_PLUGIN).map((name) =>
		name.replace(".sp", "")
	);

	test("the plugins and the rules are found", () => {
		expect(plugins).toContain("titan-store");
		expect(rules.bytes).toBeGreaterThan(200);
		expect(rules.colours.size).toBeGreaterThan(0);
	});

	for (const plugin of plugins) {
		test(`${plugin} prints phrases it has, with the right values`, () => {
			const sources = sourcesOf(plugin);
			const loaded = loadedFiles(sources.values());
			const phrases: Phrases = new Map();
			const twice: string[] = [];
			for (const name of loaded) {
				const file = `${name}.txt`;
				const found = OWN_FILE.test(file)
					? english(file).phrases
					: readOtherFile(read(join(TRANSLATIONS, file)));
				for (const [phrase, values] of found) {
					if (phrases.has(phrase)) {
						twice.push(phrase);
					}
					phrases.set(phrase, values);
				}
			}
			expect(twice).toEqual([]);
			const defines = stringDefines([...includes, ...sources.values()]);
			const { problems, used } = readUses(sources, phrases, defines, GIVEN);
			expect(problems).toEqual([]);

			const own = `${plugin}.phrases.txt`;
			if (existsSync(join(TRANSLATIONS, own))) {
				expect(loaded).toContain(`${plugin}.phrases`);
				const unused = [...english(own).phrases.keys()].filter(
					(name) => !used.has(name)
				);
				expect(unused).toEqual([]);
			}
		});
	}

	test("a phrase file is of one plugin and right in every language", () => {
		const files = names(TRANSLATIONS, OWN_FILE);
		for (const file of files) {
			expect(plugins).toContain(file.replace(".phrases.txt", ""));
			expect(english(file).problems).toEqual([]);
		}
		for (const code of names(TRANSLATIONS, LANGUAGE)) {
			for (const file of names(join(TRANSLATIONS, code), OWN_FILE)) {
				expect(files).toContain(file);
				const text = read(join(TRANSLATIONS, code, file));
				const label = `${code}/${file}`;
				expect(
					readPhraseFile(label, text, rules, code, english(file).phrases)
						.problems
				).toEqual([]);
			}
		}
	});
});

describe("the reader finds a wrong phrase", () => {
	const phrases: Phrases = new Map([
		["Plain", 0],
		["One item", 1],
		["Many items", 1],
		["Paid", 2],
	]);
	const uses = (code: string, given: string[] = []) => {
		const text = `void Show(int client, int n, const char[] name)\n{\n\t${code}\n}\n`;
		return readUses(
			new Map([["a.sp", text]]),
			phrases,
			stringDefines(['#define MARK "<%s>"']),
			given
		);
	};

	test("right prints have no problem", () => {
		for (const code of [
			'Titan_PrintToChat(client, "%t", "Plain");',
			'Titan_PrintToChat(client, "\\x04%t (%d%%)", "Paid", name, Max(n, 2), n);',
			'Titan_MenuTitle(menu, "%T\\n" ... MARK ... "\\n%T", "Plain", client, name, "One item", client, n);',
			'Titan_PrintToChat(client, "%t", n == 1 ? "One item" : "Many items", n);',
			'// "%t"\n\tPrintToServer("100%%t, a \\"quoted\\" text");',
		]) {
			expect(uses(code).problems).toEqual([]);
		}
		expect([
			...uses('Print(client, "%t", n == 1 ? "One item" : "Many items", n);')
				.used,
		]).toEqual(["One item", "Many items"]);
	});

	test("a missing phrase, too few and too many values", () => {
		for (const [code, problem] of [
			['Print(client, "%t", "Gone");', "in no phrase file"],
			['Print(client, "%t", "Paid", name);', "gets 2 values"],
			['Print(client, "%t", "Plain", name);', "gets 2 values"],
			['Print(client, "%T", "Plain");', "%T without a player"],
			['Print(client, "%T", "Paid", "a", "b");', "%T without a player"],
			['Print(client, "%t", name);', "no phrase name"],
			['Print(client, "%t", n ? "Plain" : "Paid");', "not the same values"],
			['char text[] = "%t";', "in no call"],
		] as const) {
			const { problems } = uses(code);
			expect(problems).toHaveLength(1);
			expect(problems[0]).toStartWith("a.sp:3: ");
			expect(problems[0]).toContain(problem);
		}
		expect(uses('Print(client, "%t", name);', ["a.sp:name"]).problems).toEqual(
			[]
		);
	});

	test("a function that takes a phrase is followed to its callers", () => {
		const text = [
			"void Row(Menu menu, int client, const char[] phrase, int style = 0)",
			'{\n\tFormatEx(row, sizeof(row), "%T", phrase, client);\n}\n',
			"void Outer(int client, const char[] phrase)",
			"{\n\tRow(menu, client, phrase);\n}\n",
			"void Show(int client)",
			'{\n\tOuter(client, "Plain");\n\tOuter(client, "Paid");\n\tRow(menu, client, "Gone", 1);\n}\n',
		].join("\n");
		const { problems, used } = readUses(
			new Map([["a.sp", text]]),
			phrases,
			new Map()
		);
		expect(problems).toHaveLength(2);
		expect(problems.join("\n")).toContain('"Gone" is in no phrase file');
		expect(problems.join("\n")).toContain("the phrase takes 2");
		expect(used.has("Plain")).toBe(true);
	});

	const file = (...lines: string[]) =>
		`"Phrases"\n{\n\t"Paid"\n\t{\n${lines.map((line) => `\t\t${line}\n`).join("")}\t}\n}\n`;
	const fileRules = { bytes: 40, colours: new Set(["titangrey"]) };
	const problemsOf = (...lines: string[]) =>
		readPhraseFile("a", file(...lines), fileRules).problems;

	test("a phrase file SourceMod would not take", () => {
		const format = '"#format"\t"{1:s},{2:.1f}"';
		expect(
			problemsOf(format, '"en"\t"{titangrey}You paid \\"{2}\\" for {1}, 5%%."')
		).toEqual([]);
		expect(problemsOf('"en"\t"Nothing."')).toEqual([]);
		for (const [lines, problem] of [
			[['"en"\t"Paid."', format], "has en, #format"],
			[['"#format"\t"{1:s},{3:d}"', '"en"\t"{1} {3}"'], "is not like"],
			[['"#format"\t"{1:s} {2:d}"', '"en"\t"{1} {2}"'], "is not like"],
			[[format, '"en"\t"Paid {1}."'], "has the values 1,"],
			[[format, '"en"\t"{1} {2} {2}"'], "has the values 1,2,2,"],
			[['"en"\t"For {1}."'], "has the values 1,"],
			[['"en"\t"All 5%."'], "%%"],
			[['"en"\t"{titanpink}Paid."'], "no colour"],
			[['"en"\t"\\x07FF4040Paid."'], "stay in code"],
			[['"en"\t"Paid.\\n"'], "stay in code"],
			[[`"en"\t"${"я".repeat(20)}"`], "40 bytes"],
			[['"en"\t"Paid."', '"de"\t"Bezahlt."'], "has en, de"],
		] as const) {
			const problems = problemsOf(...lines);
			expect(problems).toHaveLength(1);
			expect(problems[0]).toContain(problem);
		}
		const twice = file('"en"\t"Paid."').replace(
			"\n}\n",
			'\n\t"Paid"\n\t{\n\t\t"en"\t"Paid."\n\t}\n}\n'
		);
		expect(readPhraseFile("a", twice, fileRules).problems).toHaveLength(1);
	});

	test("another language has the values of English and no phrase of its own", () => {
		const german = (...lines: string[]) =>
			readPhraseFile("de/a", file(...lines), fileRules, "de", phrases).problems;
		expect(german('"de"\t"{2} für {1}"')).toEqual([]);
		expect(german('"de"\t"Für {1}"')).toHaveLength(1);
		expect(german('"#format"\t"{1:s},{2:s}"', '"de"\t"{2} {1}"')).toHaveLength(
			1
		);
		expect(
			readPhraseFile(
				"de/a",
				file('"de"\t"Neu"').replace('"Paid"', '"New"'),
				fileRules,
				"de",
				phrases
			).problems
		).toHaveLength(1);
	});
});
