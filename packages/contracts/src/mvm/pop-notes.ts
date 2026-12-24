// The comments of a popfile in the Mission Maker (#919). A key the editor has
// a field for becomes that field, so its comments are kept beside the fields
// and go back to the key on export. Those whose key is gone go to the end of
// their block: nothing its maker wrote is lost.

import type { KvNode, KvNote } from "./keyvalues";

/** The comments of one key. */
interface KeyNote {
	key: string;
	note: KvNote;
	/** What it said, to tell keys apart that can stand more than once. */
	value: string;
}

export interface BlockNotes {
	keys?: KeyNote[];
	/** The comments of the block itself. */
	own?: KvNote;
	/** The condition of the block itself. */
	when?: string;
}

export interface HasNotes {
	notes?: BlockNotes;
}

/** Keys a block can have several of, each with its own value. */
const REPEATED = new Set(["attributes", "item", "where"]);

const plain = (text: string) => text.trim().toLowerCase();

const valueText = ({ value }: KvNode) =>
	typeof value === "string" ? plain(value) : "";

/** Keeps the comments of a key that became a field of `target`. */
export function keepNote(target: HasNotes, node: KvNode): void {
	if (node.note) {
		const kept: KeyNote = {
			key: plain(node.key),
			note: node.note,
			value: valueText(node),
		};
		target.notes = {
			...target.notes,
			keys: [...(target.notes?.keys ?? []), kept],
		};
	}
}

/** The comments and the condition of a block, for what it becomes. */
export const notesOf = ({ note, when }: KvNode): HasNotes =>
	note || when
		? { notes: { ...(note ? { own: note } : {}), ...(when ? { when } : {}) } }
		: {};

const linesOf = ({ above = [], beside, closed, end = [] }: KvNote) => [
	...above,
	...(beside === undefined ? [] : [beside]),
	...end,
	...(closed === undefined ? [] : [closed]),
];

const fits = ({ key, value }: KeyNote, node: KvNode) =>
	key === plain(node.key) && (!REPEATED.has(key) || value === valueText(node));

/**
 * A block with its comments: the keys written from `fields` get theirs back,
 * those of `rest` after them have their own.
 */
export function blockWithNotes(
	key: string,
	{ notes }: HasNotes,
	fields: readonly KvNode[],
	rest: readonly KvNode[] = []
): KvNode {
	const own = notes?.own;
	const left = [...(notes?.keys ?? [])];
	const value = fields.map((node) => {
		const at = left.findIndex((one) => fits(one, node));
		const found = at < 0 ? undefined : left.splice(at, 1)[0];
		return found ? { ...node, note: found.note } : node;
	});
	const lost = left.flatMap((one) => linesOf(one.note));
	const note =
		lost.length > 0 ? { ...own, end: [...(own?.end ?? []), ...lost] } : own;
	return {
		key,
		value: [...value, ...rest],
		...(note ? { note } : {}),
		...(notes?.when ? { when: notes.when } : {}),
	};
}

/** The nodes without a comment, to compare what they tell the game. */
export const withoutNotes = (nodes: readonly KvNode[]): KvNode[] =>
	nodes.map(({ note: _, value, ...node }) => ({
		...node,
		value: typeof value === "string" ? value : withoutNotes(value),
	}));
