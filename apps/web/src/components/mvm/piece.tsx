"use client";

// A wave, a squad or a support mission on the page (#1618): which one a card
// is, so the buttons and shortcuts inside it know what to copy or cut.

import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useRef,
} from "react";

import {
	PIECE_KINDS,
	type PieceKind,
	type PieceRef,
} from "@/lib/mvm/clipboard";

interface PieceTools {
	copy: (pieces: readonly PieceRef[]) => void;
	cut: (pieces: readonly PieceRef[]) => void;
}

const Tools = createContext<PieceTools | null>(null);
const Piece = createContext<PieceRef | null>(null);

export const PieceToolsProvider = Tools.Provider;

/** Tells what is inside which piece it belongs to. */
export function PieceProvider({
	children,
	id,
	kind,
}: PieceRef & { children: ReactNode }) {
	const piece = useMemo(() => ({ id, kind }), [id, kind]);
	return <Piece.Provider value={piece}>{children}</Piece.Provider>;
}

/** Copy and cut for the piece this is in; null outside of one. */
export function usePieceTools() {
	const tools = useContext(Tools);
	const piece = useContext(Piece);
	return tools && piece
		? { copy: () => tools.copy([piece]), cut: () => tools.cut([piece]) }
		: null;
}

/** For the element around a piece. */
export const pieceAttribute = (kind: PieceKind, id: string) => ({
	"data-piece": `${kind}:${id}`,
});

/** The piece an element is in, the innermost one. */
function pieceAt(target: EventTarget | null): PieceRef | null {
	const frame =
		target instanceof Element
			? target.closest<HTMLElement>("[data-piece]")
			: null;
	const [name = "", id = ""] = frame?.dataset.piece?.split(":") ?? [];
	const kind = PIECE_KINDS.find((one) => one === name);
	return kind && id ? { id, kind } : null;
}

/**
 * The piece that was last pressed or focused, for shortcuts: `on` goes on the
 * element around them all. The bar with the tools leaves it as it is.
 */
export function usePressedPiece() {
	const pressed = useRef<PieceRef | null>(null);
	const press = ({ target }: { target: EventTarget }) => {
		if (!(target instanceof Element && target.closest("[data-edit-bar]"))) {
			pressed.current = pieceAt(target);
		}
	};
	return {
		get: () => pressed.current,
		on: { onFocus: press, onPointerDown: press },
	};
}

/** Brings a piece into view and focuses it, as soon as it is on the page. */
export function useReveal(): (piece: PieceRef | null) => void {
	const wanted = useRef<PieceRef | null>(null);
	useEffect(() => {
		if (!wanted.current) {
			return;
		}
		const { id, kind } = wanted.current;
		const frame = document.querySelector(
			`[data-piece="${CSS.escape(`${kind}:${id}`)}"]`
		);
		if (frame) {
			wanted.current = null;
			frame
				.querySelector<HTMLElement>(
					"button[aria-expanded], button[aria-pressed]"
				)
				?.focus({ preventScroll: true });
			frame.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
	});
	return (piece) => {
		wanted.current = piece;
	};
}
