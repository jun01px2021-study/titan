/**
 * What changed between two versions of a text, word by word, for the edit
 * history (#908). Without React (unit-tested).
 */
export interface DiffPart {
	/** Where the part starts in the diff: unique, so also its key. */
	at: number;
	kind: "added" | "removed" | "same";
	text: string;
}

const TOKEN_RE = /\s+|\S+/g;
/** Changed words of the one text times those of the other, compared at most. */
const MAX_CELLS = 1_000_000;

type Step = Pick<DiffPart, "kind" | "text">;

/** How many words `a` from i and `b` from j have in common, in order. */
function commonWords(a: readonly string[], b: readonly string[]) {
	const width = b.length + 1;
	const table = new Uint32Array((a.length + 1) * width);
	const cell = (i: number, j: number) => table[i * width + j] ?? 0;
	for (let i = a.length - 1; i >= 0; i -= 1) {
		for (let j = b.length - 1; j >= 0; j -= 1) {
			table[i * width + j] =
				a[i] === b[j]
					? cell(i + 1, j + 1) + 1
					: Math.max(cell(i + 1, j), cell(i, j + 1));
		}
	}
	return cell;
}

/** The steps from `a` to `b` that keep the most words. */
function compare(a: readonly string[], b: readonly string[]): Step[] {
	if (a.length * b.length > MAX_CELLS) {
		return [
			{ kind: "removed", text: a.join("") },
			{ kind: "added", text: b.join("") },
		];
	}
	const cell = commonWords(a, b);
	const steps: Step[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		const old = a[i];
		const now = b[j];
		if (old !== undefined && old === now) {
			steps.push({ kind: "same", text: old });
			i += 1;
			j += 1;
		} else if (
			old !== undefined &&
			(now === undefined || cell(i + 1, j) >= cell(i, j + 1))
		) {
			steps.push({ kind: "removed", text: old });
			i += 1;
		} else {
			steps.push({ kind: "added", text: now ?? "" });
			j += 1;
		}
	}
	return steps;
}

/** Changed words with only a space between them read as one change. */
function group(steps: readonly Step[]): DiffPart[] {
	const parts: DiffPart[] = [];
	let gone = "";
	let came = "";
	let gap = "";
	const add = (kind: DiffPart["kind"], text: string) => {
		const last = parts.at(-1);
		if (last?.kind === kind) {
			last.text += text;
		} else if (text) {
			parts.push({ at: last ? last.at + last.text.length : 0, kind, text });
		}
	};
	const flush = () => {
		// Spaces around words that only came (or only went) are no change.
		add("removed", gone.trim() || !came.trim() ? gone : "");
		add("added", came.trim() || !gone.trim() ? came : "");
		add("same", gap);
		gone = "";
		came = "";
		gap = "";
	};
	for (const { kind, text } of steps) {
		if (kind === "same") {
			if ((gone || came) && !text.trim()) {
				gap += text;
			} else {
				flush();
				add("same", text);
			}
		} else {
			gone += kind === "removed" ? gap + text : gap;
			came += kind === "added" ? gap + text : gap;
			gap = "";
		}
	}
	flush();
	return parts;
}

export function diffWords(before: string, after: string): DiffPart[] {
	const a = before.match(TOKEN_RE) ?? [];
	const b = after.match(TOKEN_RE) ?? [];
	let start = 0;
	while (start < a.length && a[start] === b[start]) {
		start += 1;
	}
	let end = 0;
	while (
		end < a.length - start &&
		end < b.length - start &&
		a.at(-1 - end) === b.at(-1 - end)
	) {
		end += 1;
	}
	return group([
		{ kind: "same", text: a.slice(0, start).join("") },
		...compare(
			a.slice(start, a.length - end),
			b.slice(start, b.length - end)
		),
		{ kind: "same", text: a.slice(a.length - end).join("") },
	]);
}
