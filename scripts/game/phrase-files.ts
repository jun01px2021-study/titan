/**
 * Reads the phrase files of our SourceMod plugins, translations/titan-*.phrases.txt
 * and the same files in a language folder, and says what SourceMod or a player
 * would not take (titantf/titan#2055, docs/game/TRANSLATIONS.md).
 */
import { kvBlock, parseKeyValues } from "./keyvalues";

/** The phrases of a file, with how many values each takes. */
export type Phrases = Map<string, number>;

const FORMAT_VALUE = /\{(?<index>\d+):(?<spec>[^{}]*)\}/gu;
/** SourceMod drops a phrase with a format of more than 14 letters. */
const FORMAT_SPEC = /^(?=.{1,14}$)[-+ 0]*\d*(?:\.\d+)?[A-Za-z]$/u;
const VALUE = /\{(?<index>\d+)\}/gu;
const BRACES = /\{(?<name>[^{}]*)\}/gu;
const NAMES = /^\t"(?<name>[^"]+)"[ \t]*$/gmu;
const OTHER_ESCAPE = /\\[^"]/u;
const NUMBER = /^\d+$/u;

/** How many values a `#format` has; null when SourceMod does not take it. */
function formatValues(format: string): number | null {
	const values = [...format.matchAll(FORMAT_VALUE)];
	const complete =
		format.replace(FORMAT_VALUE, "") === ",".repeat(values.length - 1);
	const inOrder = values.every(
		({ groups }, at) =>
			groups?.index === String(at + 1) && FORMAT_SPEC.test(groups.spec ?? "")
	);
	return values.length > 0 && complete && inOrder ? values.length : null;
}

/** What is wrong with one text: its values, percent signs, colours and size. */
function textProblems(
	text: string,
	values: number,
	rules: PhraseRules
): string[] {
	const problems: string[] = [];
	const used = [...text.matchAll(VALUE)].map(({ groups }) =>
		Number(groups?.index)
	);
	const wanted = Array.from({ length: values }, (_, at) => at + 1);
	if (used.sort((a, b) => a - b).join() !== wanted.join()) {
		problems.push(`has the values ${used.join()}, not each of 1 to ${values}`);
	}
	if (text.replaceAll("%%", "").includes("%")) {
		problems.push("a percent sign is written %%");
	}
	for (const { groups } of text.matchAll(BRACES)) {
		const name = groups?.name ?? "";
		if (!(NUMBER.test(name) || rules.colours.has(name))) {
			problems.push(`{${name}} is no colour of titan-chattag`);
		}
	}
	const bytes = Buffer.byteLength(
		text.replace(VALUE, "").replaceAll("%%", "%")
	);
	if (bytes >= rules.bytes) {
		problems.push(`${bytes} bytes, a chat line holds ${rules.bytes - 1}`);
	}
	return problems;
}

export interface PhraseRules {
	/** TITAN_CHAT_PRINT_BYTES, with the end of the text. */
	bytes: number;
	/** The {titan...} colours titan-chattag knows. */
	colours: Set<string>;
}

/**
 * The phrases of one file and what is wrong with them. A file of another
 * language (`english` given) has only the texts: the values are in English.
 */
export function readPhraseFile(
	label: string,
	text: string,
	rules: PhraseRules,
	language = "en",
	english?: Phrases
): { phrases: Phrases; problems: string[] } {
	const phrases: Phrases = new Map();
	const problems: string[] = [];
	const add = (name: string, problem: string) =>
		problems.push(`${label}: "${name}": ${problem}`);
	for (const [at, line] of text.split("\n").entries()) {
		if (OTHER_ESCAPE.test(line)) {
			problems.push(`${label}:${at + 1}: colours and line breaks stay in code`);
		}
	}
	const block = kvBlock(parseKeyValues(text), "Phrases");
	const names = [...text.matchAll(NAMES)].map(({ groups }) => groups?.name);
	for (const name of Object.keys(block)) {
		if (names.filter((other) => other === name).length !== 1) {
			add(name, "is not there exactly once");
		}
		const entry = kvBlock(block, name);
		const keys = Object.keys(entry);
		const format = entry["#format"];
		const values =
			typeof format === "string" ? (formatValues(format) ?? -1) : 0;
		const wanted = format === undefined ? [language] : ["#format", language];
		if (keys.join() !== wanted.join()) {
			add(name, `has ${keys.join(", ")}, not ${wanted.join(", ")}`);
			continue;
		}
		if (values === -1) {
			add(name, `its #format ${format} is not like {1:s},{2:d}`);
			continue;
		}
		if (english && (format !== undefined || !english.has(name))) {
			add(name, "is not in the English file, or has a #format of its own");
			continue;
		}
		const takes = english?.get(name) ?? values;
		phrases.set(name, takes);
		for (const problem of textProblems(String(entry[language]), takes, rules)) {
			add(name, problem);
		}
	}
	return { phrases, problems };
}

/** The names and values of a phrase file of others, without a check. */
export function readOtherFile(text: string): Phrases {
	const block = kvBlock(parseKeyValues(text), "Phrases");
	return new Map(
		Object.keys(block).map((name) => {
			const format = kvBlock(block, name)["#format"];
			return [
				name,
				typeof format === "string"
					? [...format.matchAll(FORMAT_VALUE)].length
					: 0,
			];
		})
	);
}
