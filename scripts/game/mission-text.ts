// What the game skips without a word when it reads a popfile (titantf/titan#2070): a line whose value is
// missing takes the next line as its value, and a Wave or Mission inside another block never runs.

/** One word of a popfile: a comment, a quoted text, a bracket or a bare word. */
const TOKEN = /\/\/[^\n]*|"[^"]*"|[{}]|[^\s{}"]+/gu;
/** A condition such as [$SIGSEGV] behind a key or a value. */
const CONDITION = /^\[.*\]$/u;
const NEWLINE = /\n/gu;
const QUOTES = /^"|"$/gu;

/** Blocks that the game only reads outside these ones. */
const NEVER_INSIDE: Record<string, readonly string[]> = {
	mission: ["mission", "templates", "tfbot", "wave", "wavespawn"],
	templates: ["mission", "tfbot", "wave", "wavespawn"],
	wave: ["mission", "templates", "tfbot", "wave", "wavespawn"],
	wavespawn: ["mission", "templates", "tfbot", "wavespawn"],
};

interface Key {
	line: number;
	name: string;
}

/** The lines of a popfile that the game reads another way than they look. */
export function missionFaults(text: string): string[] {
	const faults: string[] = [];
	const open: string[] = [];
	let key: Key | null = null;
	let line = 1;
	let seen = 0;
	for (const match of text.matchAll(TOKEN)) {
		const [token] = match;
		if (token.startsWith("//") || CONDITION.test(token)) {
			continue;
		}
		line += text.slice(seen, match.index).match(NEWLINE)?.length ?? 0;
		seen = match.index;
		if (token === "{") {
			const name = key?.name.toLowerCase() ?? "";
			const outer = open.find((block) => NEVER_INSIDE[name]?.includes(block));
			if (outer !== undefined) {
				faults.push(`${line}: ${name} inside ${outer}`);
			}
			open.push(name);
			key = null;
		} else if (token === "}") {
			if (key !== null) {
				faults.push(`${key.line}: no value for ${key.name}`);
			}
			open.pop();
			key = null;
		} else if (key === null) {
			key = { line, name: token.replaceAll(QUOTES, "") };
		} else {
			// A script of many lines may start on the line below its key.
			if (key.line !== line && !token.includes("\n")) {
				faults.push(`${key.line}: no value for ${key.name}`);
			}
			key = null;
		}
	}
	return faults;
}
