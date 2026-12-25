"use client";

// The search over every attribute of the game and Rafmod (#1618), those that
// suit the robot and its weapons first.

import {
	ATTRIBUTES,
	type AttributeInfo,
	attributeFit,
} from "@hype/contracts/mvm/catalog/attributes";
import { searchIndex } from "@hype/contracts/mvm/catalog/search";
import { namedStatShape } from "@hype/contracts/stats/named-stats";
import { useCallback } from "react";

import { TypedName } from "../chip-field";
import { useRobotUse, useWeaponUse } from "./robot-use";
import { SearchPicker } from "./search-picker";
import { useRecent } from "./use-option-prefs";

const INDEX = searchIndex(ATTRIBUTES, (info) => info);

const keyOf = (name: string) => name.trim().toLowerCase();

export function AttributePicker({
	names,
	onOpenChange,
	onPick,
	open,
}: {
	/** The attributes that are there already. */
	names: readonly string[];
	onOpenChange: (open: boolean) => void;
	onPick: (name: string) => void;
	open: boolean;
}) {
	const use = useRobotUse();
	const weapon = useWeaponUse();
	const [recent, addRecent] = useRecent("attributes");
	const boost = useCallback(
		(info: AttributeInfo) => attributeFit(info, { on: use, recent, weapon }),
		[recent, use, weapon]
	);
	const rowOf = useCallback(
		(info: AttributeInfo) => {
			const shape = namedStatShape(info.name);
			return {
				added: names.some((name) => keyOf(name) === keyOf(info.name)),
				badges: info.for,
				group: info.group,
				label: info.means,
				name: info.name,
				rafmod: info.rafmod,
				stats: shape ? [shape] : undefined,
			};
		},
		[names]
	);
	const pick = (name: string) => {
		addRecent(name);
		onPick(name);
	};
	return (
		<SearchPicker
			boost={boost}
			description="Search in plain words or by the game's own name."
			footer={
				<TypedName
					label="Add by full name"
					onAdd={(name) => {
						onOpenChange(false);
						pick(name);
					}}
				/>
			}
			index={INDEX}
			onOpenChange={onOpenChange}
			onPick={(info) => pick(info.name)}
			open={open}
			placeholder="Faster shooting, more health…"
			rowOf={rowOf}
			title="Add an attribute"
		/>
	);
}
