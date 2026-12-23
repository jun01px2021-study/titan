"use client";

// A map event (#919, #1618): which map object gets which order, with what
// value and after how long. Both names come from a search, and the orders the
// object takes go first.

import { useCallback } from "react";

import { nodeOf, nodesOf, textOf, withText } from "@/lib/mvm/key-nodes";
import type { NameEntry } from "@/lib/mvm/names/entry";
import { classOfTarget } from "@/lib/mvm/names/own";
import { numberOf } from "@/lib/mvm/numbers";

import { TextField } from "../fields";
import { useMissionScene } from "../mission-scene";
import { NumberField } from "../number-field";
import { FieldLabel } from "./field-label";
import type { KeyControlProps } from "./key-look";
import { timeSays } from "./key-units";
import { NameField } from "./name-field";

export function OutputControl({ look, node, onChange }: KeyControlProps) {
	const { mission } = useMissionScene();
	const nodes = nodesOf(node);
	const partOf = (key: string) => ({
		onChange: (value: string) => onChange(withText(nodes, key, value)),
		value: textOf(nodeOf(nodes, key)),
	});
	const target = partOf("Target");
	const kind = classOfTarget(mission, target.value);
	const suits = useCallback(
		({ classes }: NameEntry) => kind !== "" && Boolean(classes?.includes(kind)),
		[kind]
	);
	return (
		<fieldset className="grid min-w-0 gap-2">
			<legend className="mb-1.5">
				<FieldLabel {...look} />
			</legend>
			<div className="grid @md:grid-cols-2 gap-x-3 gap-y-4">
				<NameField
					{...target}
					group="map"
					hint="The name of the map object that gets the order."
					kind="entity"
					label="Map object"
				/>
				<NameField
					{...partOf("Action")}
					group="script"
					hint="What it is told to do."
					kind="input"
					label="Order"
					suits={suits}
				/>
				<TextField
					{...partOf("Param")}
					group="attributes"
					hint="What comes with the order, when it needs something."
					label="Value"
				/>
				<NumberField
					{...partOf("Delay")}
					blank="At once"
					group="timer"
					hint="Seconds before the order is sent."
					label="Wait"
					range={{ min: 0, step: 0.5 }}
					says={(value) => timeSays(numberOf(value) ?? -1)}
				/>
			</div>
		</fieldset>
	);
}
