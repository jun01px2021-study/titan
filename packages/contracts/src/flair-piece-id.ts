// The ids of looks players design in the Item Designer (#1630): a nameplate,
// an avatar frame or a name style whose whole design is in its id.
//
//   plate-own:<spec>   the player's own design, worn directly (Titan+)
//   plate-made:<spec>  an accepted Workshop item, worn while a copy is held
//
// The same goes for `frame-` and `name-`. This file reads the shape of an id
// only and imports nothing, so ./site-items can use it; what a spec means and
// whether it is a real one is in ./flair-piece.

export const PIECE_KINDS = ["nameplate", "frame", "nameStyle"] as const;
/** The Flair kinds a player can design one by one. */
export type PieceKind = (typeof PIECE_KINDS)[number];

const WORDS: Readonly<Record<PieceKind, string>> = {
	frame: "frame",
	nameplate: "plate",
	nameStyle: "name",
};

/** Longest id: "plate-made:" and a spec. The real ones stay under 150. */
export const PIECE_ID_MAX = 200;

const ID_RE = /^(frame|name|plate)-(made|own):([a-z0-9._-]{1,180})$/;

export interface PieceRef {
	kind: PieceKind;
	/** An accepted Workshop item; false for the player's own design. */
	made: boolean;
	spec: string;
}

/** The parts of an id that has the shape of a designed look, else null. */
export function pieceRef(id: string | null | undefined): PieceRef | null {
	const [, word, owner, spec] = ID_RE.exec(id ?? "") ?? [];
	const kind = PIECE_KINDS.find((one) => WORDS[one] === word);
	return kind && spec ? { kind, made: owner === "made", spec } : null;
}

const prefixOf = (kind: PieceKind, made: boolean): string =>
	`${WORDS[kind]}-${made ? "made" : "own"}:`;

export const pieceId = ({ kind, made, spec }: PieceRef): string =>
	`${prefixOf(kind, made)}${spec}`;

/** What the ids of every accepted Workshop look of a kind start with. */
export const madePrefix = (kind: PieceKind): string => prefixOf(kind, true);

/** The player's own design: only its designer wears it, with Titan+. */
export const isOwnPieceId = (id: string | null | undefined): boolean =>
	pieceRef(id)?.made === false;

/** An accepted Workshop look: an item like any other. */
export const isMadePieceId = (id: string | null | undefined): boolean =>
	pieceRef(id)?.made === true;
