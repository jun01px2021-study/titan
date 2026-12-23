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

/** What kind of piece this is in, if any. */
export const usePieceKind = () => useContext(Piece)?.kind;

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

const LINE = "button[aria-expanded], button[aria-pressed]";
const GRIP = "[data-grip]";

/** Whether an element is a piece's own line or grip, not a field inside it. */
function isHandle(target: Element): boolean {
	const handle = target.closest(`${LINE}, ${GRIP}`);
	const frame = handle?.closest("[data-piece]:not([data-wave-panel])");
	return (
		frame?.querySelector(LINE) === handle ||
		frame?.querySelector(GRIP) === handle
	);
}

/**
 * The piece that was last pressed or focused, for shortcuts: `on` goes on the
 * element around them all. The bar with the tools leaves it as it is. `held`
 * is whether that was its own line or grip.
 */
export function usePressedPiece() {
	const pressed = useRef<PieceRef | null>(null);
	const handle = useRef(false);
	const press = ({ target }: { target: EventTarget }) => {
		if (!(target instanceof Element && target.closest("[data-edit-bar]"))) {
			pressed.current = pieceAt(target);
			handle.current = target instanceof Element && isHandle(target);
		}
	};
	return {
		get: () => pressed.current,
		held: () => handle.current,
		on: { onFocus: press, onPointerDown: press },
	};
}

/**
 * Brings a piece into view and focuses it, or its grip, as soon as it is on
 * the page.
 */
export function useReveal() {
	const wanted = useRef<(PieceRef & { focus: string }) | null>(null);
	useEffect(() => {
		if (!wanted.current) {
			return;
		}
		const { focus, id, kind } = wanted.current;
		const frame = document.querySelector(
			`[data-piece="${CSS.escape(`${kind}:${id}`)}"]`
		);
		if (frame) {
			wanted.current = null;
			frame.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
			frame.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
	});
	return (piece: PieceRef | null, part: "grip" | "line" = "line") => {
		wanted.current = piece && {
			...piece,
			focus: part === "grip" ? GRIP : LINE,
		};
	};
}
