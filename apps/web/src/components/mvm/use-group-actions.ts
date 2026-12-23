"use client";

// What the bar does to all selected squads at once (#1618).

import { duplicateSpawns, moveSpawns, moveToNewWave } from "@/lib/mvm/arrange";
import { type PieceRef, withoutPieces } from "@/lib/mvm/clipboard";
import type { Mission } from "@/lib/mvm/mission";
import { toast } from "@/lib/toast";

import type { GroupActions } from "./squad-select";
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
}): GroupActions {
	const refs = selection.ids.map((id) => ({ id, kind: "spawn" }) as const);
	const ids = new Set(selection.ids);
	const what = squads(ids.size);
	return {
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
			const { mission: next, waveId } = to
				? { mission: moveSpawns(mission, ids, { waveId: to }), waveId: to }
				: moveToNewWave(mission, ids);
			change(next);
			focusBar();
			const at = next.waves.findIndex((wave) => wave.id === waveId) + 1;
			toast.success(`Moved ${what} to wave ${at}.`, {
				action: { label: `Open wave ${at}`, onClick: () => onOpenWave(waveId) },
			});
		},
		remove: () => {
			change(withoutPieces(mission, refs));
			focusBar();
			onSay(`Deleted ${what}.`);
		},
	};
}
