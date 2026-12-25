"use client";

import {
	SEASON_NAME_LIMITS,
	type SeasonPlan,
	type SeasonPlanInput,
} from "@hype/contracts/season-plans";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId, useState } from "react";

import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { type FormErrors, useFormErrors } from "@/hooks/use-form-errors";

import {
	amountsWords,
	automaticTitle,
	BOSS_CHOICES,
	bossHint,
	GOAL_CHOICES,
	GOAL_FIELDS,
	type SeasonPlanDraft,
	seasonPlanDraft,
	seasonPlanErrors,
	seasonPlanInput,
} from "./season-plan-model";

interface Ids {
	boss: string;
	goal: string;
	healing: string;
	kills: string;
	name: string;
	reason: string;
	rounds: string;
}

type SetField = (field: keyof Ids, patch: Partial<SeasonPlanDraft>) => void;

/** The community goal: automatic, or an amount for each of its tracks. */
function GoalFields({
	draft,
	form,
	ids,
	plan,
	set,
}: {
	draft: SeasonPlanDraft;
	form: FormErrors;
	ids: Ids;
	plan: SeasonPlan;
	set: SetField;
}) {
	if (plan.goalMade) {
		return (
			<div className="grid gap-1 text-sm">
				<p className="font-medium">Community goal</p>
				<p className="tabular-nums">{amountsWords(plan.goalMade)}</p>
				<p className="text-muted-foreground">
					Players already work on it, so it can no longer change.
				</p>
			</div>
		);
	}
	return (
		<>
			<Field>
				<FieldLabel htmlFor={ids.goal}>Community goal</FieldLabel>
				<OptionSelect
					id={ids.goal}
					onValueChange={(goal) => set("goal", { goal })}
					options={GOAL_CHOICES}
					value={draft.goal}
				/>
				<FieldDescription>
					It can change until the season has its goal, soon after the start.
					Kills count players and robots.
				</FieldDescription>
			</Field>
			{draft.goal === "own" ? (
				<div className="grid gap-4 sm:grid-cols-3">
					{GOAL_FIELDS.map(({ id, label }) => (
						<Field key={id}>
							<FieldLabel htmlFor={ids[id]}>{label}</FieldLabel>
							<Input
								autoComplete="off"
								className="tabular-nums"
								id={ids[id]}
								inputMode="numeric"
								onChange={(e) =>
									set(id, {
										amounts: { ...draft.amounts, [id]: e.target.value },
									})
								}
								value={draft.amounts[id]}
								{...form.invalid(ids[id])}
							/>
							{form.error(ids[id])}
						</Field>
					))}
				</div>
			) : null}
		</>
	);
}

/**
 * The settings of one season (#534). A dialog on a computer, a drawer on a
 * phone. Mount it when it opens: the fields start from `plan` once.
 */
export function SeasonPlanForm({
	busy,
	onClose,
	onSave,
	plan,
}: {
	busy: boolean;
	onClose: () => void;
	onSave: (input: SeasonPlanInput) => void;
	plan: SeasonPlan;
}) {
	const id = useId();
	const ids: Ids = {
		boss: `${id}-boss`,
		goal: `${id}-goal`,
		healing: `${id}-healing`,
		kills: `${id}-kills`,
		name: `${id}-name`,
		reason: `${id}-reason`,
		rounds: `${id}-rounds`,
	};
	const [draft, setDraft] = useState(() => seasonPlanDraft(plan));
	const form = useFormErrors();
	const set: SetField = (field, patch) => {
		setDraft((d) => ({ ...d, ...patch }));
		form.clear(ids[field]);
	};
	const send = () => {
		const input = seasonPlanInput(draft, plan);
		if (input) {
			onSave(input);
		}
	};
	const checks = () => {
		const errors = seasonPlanErrors(draft, plan);
		return {
			[ids.healing]: errors.healing,
			[ids.kills]: errors.kills,
			[ids.name]: errors.name,
			[ids.reason]:
				draft.reason.trim().length < MIN_REASON_LENGTH
					? `Use at least ${MIN_REASON_LENGTH} characters.`
					: null,
			[ids.rounds]: errors.rounds,
		};
	};
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent className="sm:max-w-xl">
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(send, checks)}
				>
					<DialogHeader>
						<DialogTitle>Edit {plan.name}</DialogTitle>
						<DialogDescription>
							{plan.running
								? "This season is running: players see a new name at once."
								: "Players see this when the season starts."}
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={ids.name}>Name</FieldLabel>
						<Input
							autoComplete="off"
							id={ids.name}
							maxLength={SEASON_NAME_LIMITS.max}
							onChange={(e) => set("name", { name: e.target.value })}
							placeholder={`Season ${plan.number}`}
							value={draft.name}
							{...form.invalid(ids.name)}
						/>
						{form.error(ids.name) ?? (
							<FieldDescription>
								Leave it empty for Season {plan.number}: the season page then
								says {automaticTitle(plan)}. The battle pass gets the same name.
							</FieldDescription>
						)}
					</Field>
					<Field>
						<FieldLabel htmlFor={ids.boss}>Boss on Orange maps</FieldLabel>
						<OptionSelect
							id={ids.boss}
							onValueChange={(boss) => set("boss", { boss })}
							options={BOSS_CHOICES}
							value={draft.boss}
						/>
						<FieldDescription>
							{bossHint(draft.boss)} Game servers follow within about 5 minutes.
						</FieldDescription>
					</Field>
					<GoalFields
						draft={draft}
						form={form}
						ids={ids}
						plan={plan}
						set={set}
					/>
					<Field>
						<FieldLabel htmlFor={ids.reason}>Reason</FieldLabel>
						<Input
							id={ids.reason}
							maxLength={500}
							minLength={MIN_REASON_LENGTH}
							onChange={(e) => set("reason", { reason: e.target.value })}
							required
							value={draft.reason}
							{...form.invalid(ids.reason)}
						/>
						{form.error(ids.reason) ?? (
							<FieldDescription>
								Stored in the staff audit log, which every admin can read.
							</FieldDescription>
						)}
					</Field>
					<DialogFooter>
						<Button onClick={onClose} type="button" variant="outline">
							Cancel
						</Button>
						<Button busy={busy} type="submit">
							{busy ? "Saving…" : "Save"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
