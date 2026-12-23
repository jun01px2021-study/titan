"use client";

// Copy, cut and paste in the Mission Maker (#1618; lib/mvm/clipboard has what
// the text says). Ctrl+V comes as the browser's own paste, which asks for no
// permission; the Paste button has to read the clipboard, which can be
// refused, so the last copy is kept here as well.

import { useEffect, useRef } from "react";

import {
	type PieceRef,
	pastePieces,
	piecesLabel,
	piecesOf,
	readPieces,
	withoutPieces,
	writePieces,
} from "@/lib/mvm/clipboard";
import { waveAfterStep } from "@/lib/mvm/history";
import type { Mission } from "@/lib/mvm/mission";
import { toast } from "@/lib/toast";

import { isForEditor } from "./use-edit-keys";

/** The last copy, and whether the clipboard did not take it. */
const last: { refused: boolean; text: string } = { refused: false, text: "" };

async function putText(text: string) {
	last.text = text;
	try {
		await navigator.clipboard.writeText(text);
		last.refused = false;
	} catch {
		last.refused = true;
	}
}

async function takeText(): Promise<string> {
	if (last.refused) {
		return last.text;
	}
	try {
		return await navigator.clipboard.readText();
	} catch {
		return last.text;
	}
}

interface Editor {
	change: (mission: Mission) => void;
	mission: Mission;
	/** Called with the wave to open and the piece to show. */
	onDone: (waveId: string | undefined, piece: PieceRef | null) => void;
	/** The piece to paste after. */
	place: () => PieceRef | null;
	/** The open wave. */
	waveId: string | undefined;
}

export function useMissionClipboard(editor: Editor) {
	// The latest one, for a paste that waits for the clipboard; null once the
	// mission is closed.
	const live = useRef<Editor | null>(editor);
	useEffect(() => {
		live.current = editor;
		return () => {
			live.current = null;
		};
	});

	const paste = (text: string) => {
		if (!live.current) {
			return;
		}
		const { change, mission, onDone, place, waveId } = live.current;
		const read = readPieces(text);
		if (!read.ok) {
			toast.error(read.error);
			return;
		}
		const pasted = pastePieces(mission, read.clip, {
			after: place()?.id,
			waveId,
		});
		change(pasted.mission);
		onDone(pasted.waveId, pasted.first);
		toast.success(`Pasted ${piecesLabel(read.clip)}.`);
	};
	const pasteLatest = useRef(paste);
	useEffect(() => {
		pasteLatest.current = paste;
	});
	useEffect(() => {
		const onPaste = (event: ClipboardEvent) => {
			if (isForEditor(event)) {
				event.preventDefault();
				pasteLatest.current(
					last.refused
						? last.text
						: (event.clipboardData?.getData("text/plain") ?? "")
				);
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, []);

	/** Puts the pieces on the clipboard; answers what they are, or "". */
	const take = (refs: readonly PieceRef[]): string => {
		const pieces = piecesOf(editor.mission, refs);
		const label = piecesLabel(pieces);
		if (label) {
			putText(writePieces(editor.mission, pieces));
		}
		return label;
	};
	return {
		copy: (refs: readonly PieceRef[]) => {
			const label = take(refs);
			if (label) {
				toast.success(`Copied ${label}.`);
			}
		},
		cut: (refs: readonly PieceRef[]) => {
			const label = take(refs);
			if (label) {
				const { change, mission, onDone, waveId } = editor;
				const after = withoutPieces(mission, refs);
				change(after);
				onDone(waveAfterStep(mission, after, waveId), null);
				toast.success(`Cut ${label}..`);
			}
		},
		/** For a button: reads the clipboard first. */
		paste: () => takeText().then((text) => pasteLatest.current(text)),
	};
}
