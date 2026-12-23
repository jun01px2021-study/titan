"use client";

// The squads of the open wave that are selected (#1618; lib/mvm/selection has
// the rules). Opening another wave ends it.

import { useState } from "react";

import type { Wave } from "@/lib/mvm/mission";
import {
	NO_SELECTION,
	rangeTo,
	type Selection,
	selectionOf,
	toggled,
} from "@/lib/mvm/selection";

export interface SquadSelection {
	/** Selecting: the bar and the ticks show. */
	active: boolean;
	all: () => void;
	/** Everything back to normal. */
	end: () => void;
	/** Goes along to another wave the squads were moved to. */
	follow: (waveId: string) => void;
	has: (id: string) => boolean;
	/** The selected squads, in the wave's order. */
	ids: readonly string[];
	/** Select mode: a press on a squad selects it instead of opening it. */
	mode: boolean;
	range: (id: string, more: boolean) => void;
	set: (ids: readonly string[]) => void;
	start: () => void;
	toggle: (id: string) => void;
}

export function useSquadSelection(wave: Wave | undefined): SquadSelection {
	const [kept, setKept] = useState({
		mode: false,
		selection: NO_SELECTION,
		waveId: wave?.id,
	});
	const here = kept.waveId === wave?.id;
	const selection = here ? kept.selection : NO_SELECTION;
	const mode = here && kept.mode;
	const order = wave?.spawns.map(({ id }) => id) ?? [];
	const ids = order.filter((id) => selection.ids.has(id));
	const keep = (next: Selection, nextMode = mode) =>
		setKept({ mode: nextMode, selection: next, waveId: wave?.id });
	return {
		active: mode || ids.length > 0,
		all: () => keep(selectionOf(order)),
		end: () => keep(NO_SELECTION, false),
		follow: (waveId) => setKept({ mode, selection, waveId }),
		has: (id) => selection.ids.has(id),
		ids,
		mode,
		range: (id, more) => keep(rangeTo(selection, id, order, more)),
		set: (next) => keep(selectionOf(next)),
		start: () => keep(selection, true),
		toggle: (id) => keep(toggled(selection, id)),
	};
}
