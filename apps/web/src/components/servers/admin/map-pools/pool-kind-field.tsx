"use client";

import type { PoolType } from "@hype/contracts/staff-map-pools";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { useId, useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";

import { withType } from "./multimod-draft";
import type { PoolDraftState } from "./use-pool-draft";

const KINDS: readonly { hint: string; title: string; value: PoolType }[] = [
	{
		hint: "A list of maps, played in order.",
		title: "Rotation",
		value: "rotation",
	},
	{
		hint: "A whole umc_mapcycle.txt: categories with their maps and options, for servers that vote on the next mode.",
		title: "Multi-Mod",
		value: "multimod",
	},
];

/** What kind of pool it is. */
export function PoolKindField({
	disabled = false,
	onChange,
	value,
}: {
	disabled?: boolean;
	onChange: (value: PoolType) => void;
	value: PoolType;
}) {
	const id = useId();
	return (
		<div className="space-y-2">
			<p className="font-medium text-sm" id={id}>
				Kind
			</p>
			<RadioGroup
				aria-labelledby={id}
				disabled={disabled}
				onValueChange={(next) =>
					onChange(next === "multimod" ? "multimod" : "rotation")
				}
				value={value}
			>
				{KINDS.map((kind) => (
					<label
						className="flex cursor-pointer gap-3 rounded-xl bg-tint px-3.5 py-3 has-data-checked:bg-tint-strong"
						htmlFor={`${id}-${kind.value}`}
						key={kind.value}
					>
						<RadioGroupItem
							className="mt-0.5"
							id={`${id}-${kind.value}`}
							value={kind.value}
						/>
						<span className="min-w-0">
							<span className="block font-medium text-sm">{kind.title}</span>
							<span className="block text-muted-foreground text-xs">
								{kind.hint}
							</span>
						</span>
					</label>
				))}
			</RadioGroup>
		</div>
	);
}

/** The kind of the pool on the page. Asks before categories are lost. */
export function DraftKindField({
	canEdit,
	edit,
}: {
	canEdit: boolean;
	edit: PoolDraftState;
}) {
	const [asking, setAsking] = useState(false);
	const { draft } = edit;
	const change = (type: PoolType) => edit.setDraft(withType(draft, type));
	return (
		<>
			<PoolKindField
				disabled={!canEdit}
				onChange={(type) => {
					if (type === draft.type) {
						return;
					}
					if (type === "rotation" && draft.categories.length > 0) {
						setAsking(true);
					} else {
						change(type);
					}
				}}
				value={draft.type}
			/>
			<ConfirmDialog
				confirmLabel="Make it a rotation"
				description="Only maps that are switched on stay. The categories, options and notes go when you save. The versions before that save still have them."
				destructive
				onConfirm={() => change("rotation")}
				onOpenChange={setAsking}
				open={asking}
				title="Make it a rotation?"
			/>
		</>
	);
}
