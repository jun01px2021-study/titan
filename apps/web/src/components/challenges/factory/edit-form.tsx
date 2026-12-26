"use client";

// The fields of a campaign in the editor (#2089): its text, its steps in order
// and its bonus.
import {
	type FactorySetDetail,
	MAX_FACTORY_STEPS,
} from "@hype/contracts/challenge-factory";
import { Button } from "@hype/ui/components/button";
import {
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";

import { api } from "@/lib/api-client";
import { moveItem } from "@/lib/mvm/reorder";
import { toast } from "@/lib/toast";

import type { FactoryOptions } from "../types";
import { errorMessage } from "../utils";
import {
	blankStep,
	draftOf,
	editBody,
	isChanged,
	type SetDraft,
	type StepDraft,
} from "./edit-model";
import { EditStep } from "./edit-step";
import { newGoal } from "./objective-fields";
import { RewardItems } from "./reward-items";
import { Field, OPTIONS_KEY } from "./shared";

/** The steps in order, one open at a time. */
function EditSteps({
	maxQuantity,
	modules,
	onChange,
	onOpen,
	open,
	steps,
}: {
	maxQuantity?: number;
	modules: FactoryOptions["modules"];
	onChange: (steps: StepDraft[]) => void;
	onOpen: (key: string | null) => void;
	open: string | null;
	steps: StepDraft[];
}) {
	const [made, setMade] = useState(1);
	const add = () => {
		const key = `new-step-${made}`;
		const goal = newGoal(modules[0]?.id ?? "");
		// Its own field ids: the page behind has a goal form too.
		const rows = goal.rows.map((row) => ({ ...row, key: `${key}-goal` }));
		setMade(made + 1);
		onChange([...steps, blankStep(key, { ...goal, rows })]);
		onOpen(key);
	};
	return (
		<fieldset className="min-w-0 space-y-2">
			<legend className="mb-2 font-medium text-sm">Steps</legend>
			<ol className="space-y-2">
				{steps.map((step, at) => (
					<EditStep
						at={at}
						count={steps.length}
						key={step.key}
						maxQuantity={maxQuantity}
						modules={modules}
						onChange={(patch) =>
							onChange(
								steps.map((s) => (s.key === step.key ? { ...s, ...patch } : s))
							)
						}
						onMove={(to) => onChange(moveItem(steps, at, to))}
						onOpen={() => onOpen(open === step.key ? null : step.key)}
						onRemove={() => onChange(steps.filter((s) => s.key !== step.key))}
						open={open === step.key}
						step={step}
					/>
				))}
			</ol>
			{steps.length < MAX_FACTORY_STEPS ? (
				<Button onClick={add} type="button" variant="secondary">
					<PlusIcon aria-hidden="true" />
					Add step
				</Button>
			) : null}
		</fieldset>
	);
}

export function EditForm({
	onChanged,
	onClose,
	onSaved,
	options,
	set,
}: {
	/** There is something to save, or not any more. */
	onChanged: (changed: boolean) => void;
	onClose: () => void;
	onSaved: () => void;
	options: FactoryOptions;
	set: FactorySetDetail;
}) {
	const queryClient = useQueryClient();
	const [draft, setDraft] = useState<SetDraft>(() => draftOf(set));
	const [open, setOpen] = useState<string | null>(null);
	const maxQuantity = options.limits?.maxRewardQuantity;
	const change = (patch: Partial<SetDraft>) => {
		const next = { ...draft, ...patch };
		setDraft(next);
		onChanged(isChanged(next, set));
	};
	const save = useMutation({
		mutationFn: () =>
			api.put<{ set: FactorySetDetail }>(
				`/api/challenges/factory/sets/${set.id}/content`,
				editBody(draft)
			),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: ({ set: saved }) => {
			toast.success(`Campaign “${saved.name}” saved`);
			queryClient.invalidateQueries({ queryKey: OPTIONS_KEY });
			onSaved();
		},
	});
	const submit = (e: FormEvent) => {
		e.preventDefault();
		// The browser checks open fields only: a closed step can miss its name.
		const unnamed = draft.steps.find((step) => !step.name.trim());
		if (unnamed) {
			setOpen(unnamed.key);
			toast.error("Give every step a name.");
			return;
		}
		save.mutate();
	};
	return (
		<form className="space-y-4" onSubmit={submit}>
			<DialogHeader>
				<DialogTitle>Edit campaign</DialogTitle>
				<DialogDescription>
					Changes count at once, also for players who are on it. What they
					finished stays finished.
				</DialogDescription>
			</DialogHeader>
			<Field htmlFor="edit-set-name" label="Name">
				<Input
					id="edit-set-name"
					maxLength={120}
					onChange={(e) => change({ name: e.target.value })}
					required
					value={draft.name}
				/>
			</Field>
			<Field htmlFor="edit-set-text" label="Description">
				<Textarea
					id="edit-set-text"
					maxLength={2000}
					onChange={(e) => change({ description: e.target.value })}
					value={draft.description}
				/>
			</Field>
			{set.isRoot ? (
				<div className="flex min-h-10 items-center gap-3">
					<Switch
						aria-describedby="edit-set-new-hint"
						checked={draft.newPlayersOnly}
						id="edit-set-new"
						onCheckedChange={(newPlayersOnly) => change({ newPlayersOnly })}
					/>
					<div className="min-w-0">
						<Label htmlFor="edit-set-new">New players only</Label>
						<p className="text-muted-foreground text-xs" id="edit-set-new-hint">
							It starts with a player's first join. Nobody else gets it.
						</p>
					</div>
				</div>
			) : null}
			<EditSteps
				maxQuantity={maxQuantity}
				modules={options.modules}
				onChange={(steps) => change({ steps })}
				onOpen={setOpen}
				open={open}
				steps={draft.steps}
			/>
			<Field
				hint="Steps needed for the campaign bonus: 0 = all, -1 = no bonus, N = any N."
				htmlFor="edit-set-req"
				label="Campaign reward requirements"
			>
				<Input
					className="w-28 tabular-nums"
					id="edit-set-req"
					max={1000}
					min={-1}
					onChange={(e) => change({ rewardRequirement: e.target.value })}
					required
					type="number"
					value={draft.rewardRequirement}
				/>
			</Field>
			<Field label="Campaign reward items">
				<RewardItems
					maxQuantity={maxQuantity}
					onChange={(rewards) => change({ rewards })}
					value={draft.rewards}
				/>
			</Field>
			<DialogFooter>
				<Button onClick={onClose} type="button" variant="secondary">
					Cancel
				</Button>
				<Button busy={save.isPending} type="submit">
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}
