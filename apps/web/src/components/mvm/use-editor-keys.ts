"use client";

// What each shortcut does to the open mission (#1618; lib/mvm/shortcuts has
// the keys). Every one of them has a button as well.

import { duplicatePiece, pieceBeside } from "@/lib/mvm/arrange";
import {
	type PieceRef,
	piecesLabel,
	piecesOf,
	withoutPieces,
} from "@/lib/mvm/clipboard";
import type { Mission, Wave } from "@/lib/mvm/mission";
import { toast } from "@/lib/toast";

import type { GroupActions } from "./squad-select";
import { useEditKeys } from "./use-edit-keys";
import type { SquadSelection } from "./use-squad-selection";

/** Marked text keeps Ctrl+C and Ctrl+X. */
const textMarked = () => window.getSelection()?.isCollapsed === false;

export function useEditorKeys({
	actions,
	change,
	clipboard,
	mission,
	onAddRobots,
	onAddWave,
	onHelp,
	onOpenWave,
	pressed,
	redo,
	reveal,
	selection,
	undo,
	wave,
}: {
	/** For the selected squads. */
	actions: GroupActions;
	change: (mission: Mission) => void;
	clipboard: Record<"copy" | "cut", (pieces: readonly PieceRef[]) => void>;
	mission: Mission;
	onAddRobots: () => void;
	onAddWave: () => void;
	onHelp: () => void;
	onOpenWave: (id: string) => void;
	/** The piece last pressed or focused; `held` by its own line or grip. */
	pressed: { get: () => PieceRef | null; held: () => boolean };
	redo: () => void;
	reveal: (piece: PieceRef | null) => void;
	selection: SquadSelection;
	undo: () => void;
	wave: Wave | undefined;
}) {
	const { waves } = mission;
	/** The selected squads, else the pressed piece; false when there is none. */
	const onPicked = (
		all: () => void,
		one: (piece: PieceRef) => unknown
	): unknown => {
		if (selection.ids.length > 0) {
			return all();
		}
		const piece = pressed.get();
		return piece && piecesLabel(piecesOf(mission, [piece]))
			? one(piece)
			: false;
	};
	const open = (at: number): boolean => {
		const to = waves[at];
		if (!to) {
			return false;
		}
		if (to.id !== wave?.id) {
			onOpenWave(to.id);
			reveal({ id: to.id, kind: "wave" });
		}
		return true;
	};
	const step = (by: -1 | 1) =>
		open(waves.findIndex(({ id }) => id === wave?.id) + by);
	const show = (next: Mission, piece: PieceRef | null) => {
		change(next);
		if (piece?.kind === "wave") {
			onOpenWave(piece.id);
		}
		reveal(piece);
	};
	const hasSquads = (wave?.spawns.length ?? 0) > 0;

	useEditKeys({
		addRobots: () => (wave ? onAddRobots() : false),
		addWave: onAddWave,
		copy: () =>
			textMarked()
				? false
				: onPicked(actions.copy, (piece) => clipboard.copy([piece])),
		cut: () =>
			textMarked()
				? false
				: onPicked(actions.cut, (piece) => clipboard.cut([piece])),
		duplicate: () =>
			onPicked(actions.duplicate, (piece) => {
				const { copy, mission: next } = duplicatePiece(mission, piece);
				show(next, copy);
			}),
		endSelect: () => (selection.active ? selection.end() : false),
		help: onHelp,
		nextWave: () => step(1),
		openWave: (key) => open(Number(key) - 1),
		previousWave: () => step(-1),
		redo,
		remove: () =>
			onPicked(actions.remove, (piece) => {
				// In one of its fields, the key was meant for the field.
				if (!pressed.held()) {
					return false;
				}
				const label = piecesLabel(piecesOf(mission, [piece]));
				show(withoutPieces(mission, [piece]), pieceBeside(mission, piece));
				toast.success(`Deleted ${label}. Undo brings it back.`);
			}),
		select: () => {
			if (selection.active) {
				return selection.end();
			}
			return hasSquads ? selection.start() : false;
		},
		selectAll: () => (hasSquads ? selection.all() : false),
		undo,
	});
}
