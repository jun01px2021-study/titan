"use client";

// One step of a campaign in the editor (#2089): a row with its name and what
// it pays, and its fields when it is open.
import {
	type FactoryGoal,
	MAX_OPENS_AFTER_HOURS,
} from "@hype/contracts/challenge-factory";
import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import {
	ArrowDownIcon,
	ArrowUpIcon,
	ChevronDownIcon,
	Trash2Icon,
} from "lucide-react";

import type { FactoryOptions } from "../types";
import { goalFrom, goalWords, type StepDraft } from "./edit-model";
import { ObjectiveFields } from "./objective-fields";
import { type PickedReward, RewardItems } from "./reward-items";
import { Field } from "./shared";

/** "25x Gems, 1x Epic Chest". */
const rewardWords = (rewards: readonly PickedReward[]): string =>
	rewards
		.map(
			({ item, quantity }) =>
				`${quantity.toLocaleString("en-US")}x ${plainText(item.name)}`
		)
		.join(", ") || "Pays nothing";

/** What the step counts now: only the amounts change here. */
function KeptGoals({
	goals,
	onChange,
	points,
	stepKey,
}: {
	goals: FactoryGoal[];
	onChange: (points: string[]) => void;
	points: string[];
	stepKey: string;
}) {
	return (
		<ul className="space-y-2">
			{goals.map((goal, i) => {
				const id = `${stepKey}-points-${i}`;
				return (
					<li className="flex items-center gap-3" key={id}>
						<label className="min-w-0 flex-1 text-sm" htmlFor={id}>
							{goal.name ? <span className="block">{goal.name}</span> : null}
							<span className="block break-words text-muted-foreground text-xs">
								{goalWords(goal)}
							</span>
						</label>
						<Input
							className="w-24 tabular-nums"
							id={id}
							min={1}
							onChange={(e) =>
								onChange(points.map((p, n) => (n === i ? e.target.value : p)))
							}
							required
							type="number"
							value={points[i] ?? ""}
						/>
					</li>
				);
			})}
		</ul>
	);
}

function StepGoal({
	modules,
	onChange,
	step,
}: {
	modules: FactoryOptions["modules"];
	onChange: (patch: Partial<StepDraft>) => void;
	step: StepDraft;
}) {
	const { goals, key, newGoal, points } = step;
	if (!newGoal) {
		return (
			<Field
				hint={
					step.completion === "any"
						? "Any one of them finishes the step."
						: undefined
				}
				label="Goal"
			>
				<KeptGoals
					goals={goals}
					onChange={(next) => onChange({ points: next })}
					points={points}
					stepKey={key}
				/>
				<Button
					onClick={() =>
						onChange({ newGoal: goalFrom(step, modules[0]?.id ?? "") })
					}
					size="sm"
					type="button"
					variant="outline"
				>
					Change goal
				</Button>
			</Field>
		);
	}
	return (
		<div className="space-y-3">
			<ObjectiveFields
				goal={newGoal}
				modules={modules}
				onChange={(goal) => onChange({ newGoal: goal })}
			/>
			{goals.length > 0 ? (
				<div className="flex flex-wrap items-center gap-3">
					<Button
						onClick={() => onChange({ newGoal: null })}
						size="sm"
						type="button"
						variant="outline"
					>
						Keep the old goal
					</Button>
					<p className="text-muted-foreground text-xs">
						Players who have not finished this step start it again.
					</p>
				</div>
			) : null}
		</div>
	);
}

export function EditStep({
	at,
	count,
	maxQuantity,
	modules,
	onChange,
	onMove,
	onOpen,
	onRemove,
	open,
	step,
}: {
	at: number;
	count: number;
	maxQuantity?: number;
	modules: FactoryOptions["modules"];
	onChange: (patch: Partial<StepDraft>) => void;
	onMove: (to: number) => void;
	onOpen: () => void;
	onRemove: () => void;
	open: boolean;
	step: StepDraft;
}) {
	const { finished, key } = step;
	const name = step.name || "New step";
	return (
		<li className="rounded-lg bg-tint">
			<div className="flex items-center gap-1 p-1.5">
				<button
					aria-expanded={open}
					className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left hover:bg-accent"
					onClick={onOpen}
					type="button"
				>
					<ChevronDownIcon
						aria-hidden="true"
						className={open ? "size-4 shrink-0 rotate-180" : "size-4 shrink-0"}
					/>
					<span className="min-w-0">
						<span className="block truncate font-medium text-sm">
							{at + 1}. {name}
						</span>
						<span className="block truncate text-muted-foreground text-xs">
							{rewardWords(step.rewards)}
						</span>
					</span>
				</button>
				<Button
					aria-label={`Move ${name} up`}
					disabled={at === 0}
					onClick={() => onMove(at - 1)}
					size="icon-sm"
					type="button"
					variant="ghost"
				>
					<ArrowUpIcon />
				</Button>
				<Button
					aria-label={`Move ${name} down`}
					disabled={at === count - 1}
					onClick={() => onMove(at + 1)}
					size="icon-sm"
					type="button"
					variant="ghost"
				>
					<ArrowDownIcon />
				</Button>
			</div>
			{open ? (
				<div className="space-y-4 p-3 pt-1">
					<Field htmlFor={`${key}-name`} label="Name">
						<Input
							id={`${key}-name`}
							maxLength={120}
							onChange={(e) => onChange({ name: e.target.value })}
							required
							value={step.name}
						/>
					</Field>
					<Field
						hint="Players see it in game and on the website."
						htmlFor={`${key}-text`}
						label="What to do"
					>
						<Textarea
							id={`${key}-text`}
							maxLength={2000}
							onChange={(e) => onChange({ description: e.target.value })}
							value={step.description}
						/>
					</Field>
					<StepGoal modules={modules} onChange={onChange} step={step} />
					<Field
						hint="Hours after the player got the campaign. Leave empty to open at once."
						htmlFor={`${key}-opens`}
						label="Opens after (hours)"
					>
						<Input
							className="w-28 tabular-nums"
							id={`${key}-opens`}
							max={MAX_OPENS_AFTER_HOURS}
							min={1}
							onChange={(e) => onChange({ opensAfterHours: e.target.value })}
							type="number"
							value={step.opensAfterHours}
						/>
					</Field>
					<Field label="Rewards">
						<RewardItems
							maxQuantity={maxQuantity}
							onChange={(rewards) => onChange({ rewards })}
							value={step.rewards}
						/>
					</Field>
					{finished > 0 ? (
						<p className="text-muted-foreground text-xs">
							{finished === 1
								? "1 player finished this step, so it can't be removed."
								: `${finished.toLocaleString("en-US")} players finished this step, so it can't be removed.`}
						</p>
					) : (
						<Button
							disabled={count === 1}
							onClick={onRemove}
							size="sm"
							type="button"
							variant="outline"
						>
							<Trash2Icon aria-hidden="true" />
							Remove step
						</Button>
					)}
				</div>
			) : null}
		</li>
	);
}
