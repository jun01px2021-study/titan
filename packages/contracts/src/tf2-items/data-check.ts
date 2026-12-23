// Whether a new set of the TF2 item data may replace the last good one
// (#1404). Pure: files in, the files to serve or the reasons for refusing
// them out. All fourteen files pass together or none does.
//
// - Every file has the shape its readers need (./data-files.ts).
// - A few entries of a list that have not (one odd new item) are left out and
//   named; the rest goes on (#1710). Many of them mean the game files were
//   read wrong, and that is refused.
// - Every list has at least 97 % of the entries it had, and at most 3 % of
//   the known ids are gone: a half read game file never replaces good data.
// - An id that is gone keeps its last known entry, so saved listings and
//   loadouts still open. Such entries are remembered as `kept` and not
//   counted again next time, or years of small removals would add up to a
//   refusal.

import {
	TF2_DATA_FILES,
	type Tf2DataList,
	type Tf2DataRules,
	TRADE_GOODS_FILE,
	tf2DataRules,
} from "./data-files";

/** Share of a list that must still be there. */
export const TF2_DATA_MIN_SHARE = 0.97;
const MAX_ISSUES_PER_FILE = 3;
const MAX_IDS_IN_REASON = 5;
/** Entries of one list that may be left out. */
export const TF2_DATA_MAX_LEFT_OUT = 10;
const MAX_FILES_IN_REASON = 3;
const CONTROL_CHARACTERS = /\p{Cc}+/gu;

type Entries = Record<string, unknown>;

/** The files by name, as parsed from JSON. */
export type Tf2DataFiles = Readonly<Record<string, unknown>>;
/** Ids that are only kept from older data, by list id. */
export type Tf2DataKept = Readonly<Record<string, readonly string[]>>;

export interface Tf2DataCheckInput {
	files: Tf2DataFiles;
	/** Public address of the picture folder; see tf2DataRules. */
	pictureBase: string | null;
	/** The last good data; a file it lacks is only held to the floors. */
	previous: { files: Tf2DataFiles; kept: Tf2DataKept } | null;
}

export type Tf2DataCheck =
	| {
			/** Entries per file, as served. */
			counts: Record<string, number>;
			files: Record<string, unknown>;
			kept: Record<string, string[]>;
			/** The entries that were left out, each with its problem. */
			leftOut: string[];
			ok: true;
	  }
	| { ok: false; refused: string[] };

const isObject = (value: unknown): value is Entries =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** The entries of one list, or nothing when the file does not have it. */
function entriesOf(list: Tf2DataList, files: Tf2DataFiles): Entries {
	const file = Object.hasOwn(files, list.file) ? files[list.file] : undefined;
	const value = list.key === null || !isObject(file) ? file : file[list.key];
	return isObject(value) ? value : {};
}

/** `31661 "Captain Kringle"`, or the id alone. */
function labelOf(id: string, entry: unknown): string {
	const named = isObject(entry) ? (entry.n ?? entry.name) : null;
	return typeof named === "string" && named.trim()
		? `${id} "${named.replace(CONTROL_CHARACTERS, " ").trim().slice(0, 60)}"`
		: id;
}

/**
 * The files without the few entries that have not the shape of their list. A
 * list with more of them stays as it is, for the shape check to refuse.
 */
function withoutBroken(
	files: Tf2DataFiles,
	rules: Tf2DataRules
): { files: Tf2DataFiles; leftOut: string[] } {
	const clean: Record<string, unknown> = { ...files };
	/** The files of each problem: most items are in several class lists. */
	const problems = new Map<string, string[]>();
	for (const list of rules.lists) {
		const entries = entriesOf(list, clean);
		const broken = new Map<string, string>();
		for (const [id, entry] of Object.entries(entries)) {
			const issue = list.entry.safeParse(entry).error?.issues[0];
			if (issue) {
				const where = issue.path.map(String).join(".").slice(0, 100);
				broken.set(
					id,
					`${where ? `${where}: ` : ""}${issue.message.slice(0, 150)}`
				);
			}
		}
		if (broken.size === 0 || broken.size > TF2_DATA_MAX_LEFT_OUT) {
			continue;
		}
		clean[list.file] = withEntries(
			list,
			clean[list.file],
			Object.fromEntries(
				Object.entries(entries).filter(([id]) => !broken.has(id))
			)
		);
		for (const [id, problem] of broken) {
			const key = `${labelOf(id, entries[id])}: ${problem}`;
			problems.set(key, [...(problems.get(key) ?? []), list.id]);
		}
	}
	return {
		files: clean,
		leftOut: [...problems].map(([problem, lists]) => {
			const more = lists.length - MAX_FILES_IN_REASON;
			const shown = lists.slice(0, MAX_FILES_IN_REASON).join(", ");
			return `${problem} (${shown}${more > 0 ? ` and ${more} more` : ""})`;
		}),
	};
}

function nameReasons(files: Tf2DataFiles): string[] {
	const reasons = TF2_DATA_FILES.filter(
		(name) => !Object.hasOwn(files, name)
	).map((name) => `${name} is missing`);
	const unknown = Object.keys(files).filter(
		(name) => !TF2_DATA_FILES.includes(name)
	);
	if (unknown.length > 0) {
		reasons.push(`${unknown.length} files are not part of the item data`);
	}
	return reasons;
}

function shapeReasons(files: Tf2DataFiles, rules: Tf2DataRules): string[] {
	const reasons: string[] = [];
	for (const [name, schema] of rules.files) {
		const result = schema.safeParse(files[name]);
		if (result.success) {
			continue;
		}
		const { issues } = result.error;
		for (const issue of issues.slice(0, MAX_ISSUES_PER_FILE)) {
			const where =
				issue.path.map(String).join(".").slice(0, 100) || "the file";
			reasons.push(`${name}: ${where}: ${issue.message.slice(0, 150)}`);
		}
		if (issues.length > MAX_ISSUES_PER_FILE) {
			reasons.push(
				`${name}: ${issues.length - MAX_ISSUES_PER_FILE} more problems`
			);
		}
	}
	return reasons;
}

/** The ids of every weapon and cosmetic, and of every tradable trade good. */
function defindexes(files: Tf2DataFiles, rules: Tf2DataRules) {
	const equipment = new Set<string>();
	const goods = new Set<string>();
	for (const list of rules.lists) {
		if (list.file === TRADE_GOODS_FILE) {
			for (const [id, good] of Object.entries(entriesOf(list, files))) {
				if (isObject(good) && good.tradable === true) {
					goods.add(id);
				}
			}
		} else if (list.file.startsWith("items-")) {
			for (const id of Object.keys(entriesOf(list, files))) {
				equipment.add(id);
			}
		}
	}
	return { equipment, goods };
}

const some = (ids: readonly string[]): string =>
	ids.length > MAX_IDS_IN_REASON
		? `${ids.slice(0, MAX_IDS_IN_REASON).join(", ")} and ${ids.length - MAX_IDS_IN_REASON} more`
		: ids.join(", ");

/** Why the list is too small, or null. `gone` are ids the last data had. */
function sizeReason(
	list: Tf2DataList,
	count: number,
	known: number,
	gone: readonly string[]
): string | null {
	if (count < list.floor) {
		return `${list.id}: ${count} entries, at least ${list.floor} expected`;
	}
	const least = Math.ceil(known * TF2_DATA_MIN_SHARE);
	if (count < least) {
		return `${list.id}: ${count} entries, the last good data has ${known} (at least ${least} needed)`;
	}
	if (gone.length > known - least) {
		return `${list.id}: ${gone.length} of ${known} known ids are gone (at most ${known - least} allowed): ${some(gone)}`;
	}
	return null;
}

/** The file with `entries` as its list. */
function withEntries(
	list: Tf2DataList,
	file: unknown,
	entries: Entries
): unknown {
	return list.key === null
		? entries
		: { ...(isObject(file) ? file : {}), [list.key]: entries };
}

/** Checks a new set of files against the last good one. */
export function checkTf2Data(input: Tf2DataCheckInput): Tf2DataCheck {
	const rules = tf2DataRules(input.pictureBase);
	const broken = nameReasons(input.files);
	const { files: sent, leftOut } = withoutBroken(input.files, rules);
	if (broken.length === 0) {
		broken.push(...shapeReasons(sent, rules));
	}
	if (broken.length > 0) {
		return { ok: false, refused: broken };
	}

	const { equipment, goods } = defindexes(sent, rules);
	const refused: string[] = [];
	const both = [...goods].filter((id) => equipment.has(id));
	if (both.length > 0) {
		refused.push(`Both equipment and a trade good: ${some(both)}`);
	}

	const previous = input.previous ?? { files: {}, kept: {} };
	const files: Record<string, unknown> = { ...sent };
	const counts: Record<string, number> = {};
	const kept: Record<string, string[]> = {};
	for (const list of rules.lists) {
		const now = entriesOf(list, sent);
		const before = entriesOf(list, previous.files);
		const keptBefore = new Set(previous.kept[list.id] ?? []);
		const missing = Object.keys(before).filter((id) => !Object.hasOwn(now, id));
		const reason = sizeReason(
			list,
			Object.keys(now).length,
			Object.keys(before).filter((id) => !keptBefore.has(id)).length,
			missing.filter((id) => !keptBefore.has(id))
		);
		if (reason) {
			refused.push(reason);
			continue;
		}
		// An id that now is the other sort of item cannot stay what it was.
		const taken = takenBy(list, equipment, goods);
		const keep = missing.filter(
			(id) => !taken.has(id) && list.entry.safeParse(before[id]).success
		);
		const entries = {
			...Object.fromEntries(keep.map((id) => [id, before[id]])),
			...now,
		};
		files[list.file] = withEntries(list, files[list.file], entries);
		counts[list.file] =
			(counts[list.file] ?? 0) +
			(list.key === "legacy" ? 0 : Object.keys(entries).length);
		if (keep.length > 0) {
			kept[list.id] = keep;
		}
	}
	return refused.length > 0
		? // A list can be too small because of what was left out.
			{ ok: false, refused: [...refused, ...leftOut] }
		: { counts, files, kept, leftOut, ok: true };
}

const NONE: ReadonlySet<string> = new Set();

function takenBy(
	list: Tf2DataList,
	equipment: ReadonlySet<string>,
	goods: ReadonlySet<string>
): ReadonlySet<string> {
	if (list.file === TRADE_GOODS_FILE) {
		return equipment;
	}
	return list.file.startsWith("items-") ? goods : NONE;
}
