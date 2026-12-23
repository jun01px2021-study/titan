"use client";

// The search over every condition of the game (#1618), by name, number or
// plain words.

import {
	CONDITIONS,
	type ConditionInfo,
	conditionText,
} from "@hype/contracts/mvm/catalog/conditions";
import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { useCallback } from "react";

import { SearchPicker } from "./search-picker";
import { useRecent } from "./use-option-prefs";

const INDEX = searchIndex(CONDITIONS, conditionText);

const rowOf = (info: ConditionInfo) => ({
	badges: [`${info.number}`],
	group: info.group,
	label: info.label,
	means: info.means,
	name: info.name,
});

export function ConditionPicker({
	onOpenChange,
	onPick,
	onType,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	onPick: (info: ConditionInfo) => void;
	/** Takes a name or number the list does not have. */
	onType?: (text: string) => void;
	open: boolean;
}) {
	const [recent, addRecent] = useRecent("conditions");
	const boost = useCallback(
		(info: ConditionInfo) => (recent.includes(info.name) ? 0.25 : 0),
		[recent]
	);
	return (
		<SearchPicker
			boost={boost}
			description="Search in plain words, by name or by number."
			index={INDEX}
			onOpenChange={onOpenChange}
			onPick={(info) => {
				addRecent(info.name);
				onPick(info);
			}}
			onType={onType}
			open={open}
			placeholder="Crits, invisible, 57…"
			rowOf={rowOf}
			title="Pick a condition"
			typeHint="Not a condition TF2 has. Only a changed server may know it."
		/>
	);
}
