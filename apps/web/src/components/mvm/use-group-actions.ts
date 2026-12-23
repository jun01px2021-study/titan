"use client";

// What the bar does to all selected squads at once (#1618).

import { duplicateSpawns, moveSpawns, moveToNewWave } from "@/lib/mvm/arrange";
import { type PieceRef, withoutPieces } from "@/lib/mvm/clipboard";
import type { Mission } from "@/lib/mvm/mission";
import { toast } from "@/lib/toast";

import type { GroupActions } from "./squad-select";
import { NEW_WAVE } from "./use-squad-carry";
import type { SquadSelection } from "./use-squad-selection";

const squads = (count: number) => `${count} squad${count === 1 ? "" : "s"}`;

/** The button that was pressed can be gone after: focus stays in the bar. */
const focusBar = () =>
	document.querySelector<HTMLElement>("[data-select-toggle]")?.focus();

export function useGroupActions({
	change,
	clipboard,
	mission,
	onOpenWave,
	onSay,
	selection,
}: {
	change: (mission: Mission) => void;
	clipboard: Record<"copy" | "cut", (pieces: readonly PieceRef[]) => void>;
	mission: Mission;
	onOpenWave: (id: string) => void;
	/** What a screen reader hears. */
	onSay: (words: string) => void;
	selection: SquadSelection;
}) {
	const refs = selection.ids.map((id) => ({ id, kind: "spawn" }) as const);
	const ids = new Set(selection.ids);
	const what = squads(ids.size);
	/** Moves squads to a wave, or to a new one; the open wave stays open. */
	const moveTo = (moved: readonly string[], to: string) => {
		const { mission: next, waveId } =
			to === NEW_WAVE
				? moveToNewWave(mission, new Set(moved))
				: {
						mission: moveSpawns(mission, new Set(moved), { waveId: to }),
						waveId: to,
					};
		change(next);
		const at = next.waves.findIndex((wave) => wave.id === waveId) + 1;
		toast.success(`Moved ${squads(moved.length)} to wave ${at}.`, {
			action: { label: `Open wave ${at}`, onClick: () => onOpenWave(waveId) },
		});
	};
	const actions: GroupActions = {
		copy: () => clipboard.copy(refs),
		cut: () => {
			clipboard.cut(refs);
			focusBar();
		},
		duplicate: () => {
			const { copies, mission: next } = duplicateSpawns(mission, ids);
			change(next);
			selection.set(copies);
			onSay(`Duplicated ${what}.`);
		},
		move: (to) => {
			moveTo(selection.ids, to);
			focusBar();
		},
		remove: () => {
			change(withoutPieces(mission, refs));
			focusBar();
			onSay(`Deleted ${what}.`);
		},
	};
	return {
		actions,
		/** A squad, with the others when it is one of the selected. */
		groupOf: (id: string): readonly string[] =>
			selection.has(id) ? selection.ids : [id],
		moveTo,
	};
}
