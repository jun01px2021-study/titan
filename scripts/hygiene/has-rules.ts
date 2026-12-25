// Finds the `:has()` rules that make a page slow (#2004): the ones that style
// something below or beside the element they look at, as in
// `.card:has(.badge) .title`. The browser cannot tell which `.title` one new
// element touches, so it works out the styles of everything under each box it
// has looked at again. With a long feed that was 100 ms for one empty span.
// A rule that ends at the element with the `:has()` (`.card:has(.badge)`) is
// cheap. has-rules.test.ts holds the list of the exceptions.

/** Stands for a `:has()` in a selector that `outline` made simple. */
const HAS = "§";
const TEXT_OR_COMMENT = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g;
const ESCAPED = /\\./g;
const ATTRIBUTE = /\[[^\]]*\]/g;
const INNERMOST = /:([\w-]+)\(([^()]*)\)/g;
const PASSES_ON = /^(is|where|not)$/;
/** Something comes after the element with the `:has()`. */
const ENDS_ELSEWHERE = new RegExp(`${HAS}[^,]*[\\s>+~]`);
const CSS_PART = /[{};]/g;
const SPACES = /\s+/g;
const CLASS_GAP = /[\s"`]+/;
/** `group-has-*`, `peer-not-has-*`, `in-has-*`: the class is on another element. */
const LOOKS_ELSEWHERE =
	/^(group|peer|in)-(not-)?has-|^(group|peer|in)-.*:has\(/;
const HAS_VARIANT = /^(not-)?has-/;

/** The selector without brackets: `§` for a `:has()`, `x` for the rest. */
function outline(selector: string): string {
	let text = selector.replace(ESCAPED, "x").replace(ATTRIBUTE, "x");
	let last = "";
	while (text !== last) {
		last = text;
		text = text.replace(INNERMOST, (_, name: string, inner: string) => {
			if (name === "has") {
				return HAS;
			}
			if (!PASSES_ON.test(name)) {
				return "x";
			}
			if (inner.split(",").some((one) => ENDS_ELSEWHERE.test(one.trim()))) {
				return `${HAS} x`;
			}
			return inner.includes(HAS) ? HAS : "x";
		});
	}
	return text;
}

/** True when the selector styles another element than the one with `:has()`. */
export function stylesElsewhere(selector: string): boolean {
	return outline(selector)
		.split(",")
		.some((one) => ENDS_ELSEWHERE.test(one.trim()));
}

/** `text` cut at each `mark` that is not inside brackets. */
function cut(text: string, mark: string): string[] {
	const parts = [""];
	let depth = 0;
	for (const letter of text) {
		if (letter === "(" || letter === "[") {
			depth += 1;
		} else if (letter === ")" || letter === "]") {
			depth -= 1;
		}
		if (letter === mark && depth === 0) {
			parts.push("");
		} else {
			parts[parts.length - 1] += letter;
		}
	}
	return parts;
}

/** A nested selector written out in full. */
function under(parent: string, selector: string): string {
	if (!parent) {
		return selector;
	}
	return cut(selector, ",")
		.map((one) =>
			one.includes("&")
				? one.replaceAll("&", `:is(${parent})`)
				: `:is(${parent}) ${one.trim()}`
		)
		.join(",");
}

interface Block {
	/** True in a rule that is reported: what is nested in it is not again. */
	bad: boolean;
	name: string;
	selector: string;
}

/** The costly selectors of a stylesheet; a nested one as "parent { child". */
export function costlyRules(css: string): string[] {
	const text = css.replace(TEXT_OR_COMMENT, (part) =>
		part.startsWith("/*") ? "" : part.replace(CSS_PART, "_")
	);
	const found: string[] = [];
	const open: Block[] = [{ bad: false, name: "", selector: "" }];
	let start = 0;
	for (const { 0: mark, index } of text.matchAll(CSS_PART)) {
		const words = text.slice(start, index).replace(SPACES, " ").trim();
		start = index + 1;
		if (mark === "}") {
			open.pop();
		}
		const parent = open.at(-1);
		if (mark !== "{" || !parent) {
			continue;
		}
		if (words.startsWith("@")) {
			open.push(parent);
			continue;
		}
		const selector = under(parent.selector, words);
		const name = parent.name ? `${parent.name} { ${words}` : words;
		const costly = parent.bad
			? []
			: cut(words, ",").filter((one) =>
					stylesElsewhere(under(parent.selector, one))
				);
		for (const one of costly) {
			found.push(parent.name ? `${parent.name} { ${one.trim()}` : one.trim());
		}
		open.push({ bad: parent.bad || costly.length > 0, name, selector });
	}
	return found;
}

/** The selector a Tailwind variant makes of `selector`, for its shape only. */
function withVariant(selector: string, variant: string): string {
	if (HAS_VARIANT.test(variant)) {
		return `${selector}:has(x)`;
	}
	if (variant === "*" || variant === "**") {
		return `${selector} x`;
	}
	if (variant.startsWith("[") && variant.includes("&")) {
		return variant
			.slice(1, -1)
			.replaceAll("_", " ")
			.replaceAll("&", `:is(${selector})`);
	}
	return selector;
}

/** The costly Tailwind classes in a source file. */
export function costlyClasses(source: string): string[] {
	const found = new Set<string>();
	for (const word of source.split(CLASS_GAP)) {
		if (!word.includes("has")) {
			continue;
		}
		const variants = cut(word, ":").slice(0, -1);
		const selector = variants.reduce(withVariant, "x");
		if (
			variants.some((one) => LOOKS_ELSEWHERE.test(one)) ||
			stylesElsewhere(selector)
		) {
			found.add(word);
		}
	}
	return [...found];
}
