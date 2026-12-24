"use client";

// One round in the tournament form (#108): a row with its dates, task and
// cut-off, which opens into the fields.
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { cutWords, TOURNAMENT_LIMITS } from "@hype/contracts/tournaments";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { type ReactNode, useId } from "react";

import { ZonedDateTimeField } from "@/components/admin/news/utc-field";
import {
	newTask,
	taskInput,
	wholeNumber,
} from "@/components/player-contracts/designer/draft";
import { TaskLine } from "@/components/player-contracts/designer/task-line";
import { taskSentence } from "@/components/player-contracts/format";
import { formatViewerDateTime } from "@/lib/utc";
import { shiftInput, typedInstant } from "@/lib/zoned-input";

import { type RoundDraft, roundHours } from "./draft";

const DAY_MS = 86_400_000;
const NOT_DIGIT = /\D/g;

/** The date fields say what is missing under the round, not here. */
const NO_ERROR = { error: null, invalid: {} };

function RoundText({
	last,
	problem,
	round,
	zone,
}: {
	last: boolean;
	problem: string | null;
	round: RoundDraft;
	zone: string;
}) {
	const at = (value: string, stored?: string) => {
		const instant = typedInstant(value, zone, stored);
		return instant ? formatViewerDateTime(instant) : "no date";
	};
	return (
		<>
			<span className="block break-words font-medium text-sm">
				{round.name.trim() || "New round"}
				{round.opened ? " (opened, stays as it is)" : ""}
			</span>
			<span className="block text-muted-foreground text-xs">
				{at(round.startsAt, round.stored?.startsAt)} to{" "}
				{at(round.endsAt, round.stored?.endsAt)}
			</span>
			{round.task ? (
				<span className="block text-muted-foreground text-xs">
					{taskSentence(taskInput(round.task))}
				</span>
			) : null}
			<span className="block text-muted-foreground text-xs">
				{cutWords(wholeNumber(round.keep) ?? 0, last)}
			</span>
			{problem ? (
				<span className="block text-warning text-xs">{problem}</span>
			) : null}
		</>
	);
}

/** The task of the round in the site's one task designer. */
function RoundTask({
	hours,
	index,
	onChange,
	options,
	round,
}: {
	hours: number;
	index: number;
	onChange: (patch: Partial<RoundDraft>) => void;
	options: PlayerContractOptions | null;
	round: RoundDraft;
}) {
	if (!options) {
		return <p className="text-muted-foreground text-sm">Loading the tasks</p>;
	}
	return round.task ? (
		<TaskLine
			index={index}
			modules={options.modules}
			numbered={false}
			onChange={(task) => onChange({ task })}
			onRemove={null}
			// Everyone plays on their own server, so a round has none.
			options={{ ...options, servers: [] }}
			runLimitHours={hours}
			task={round.task}
		/>
	) : (
		<Button
			className="h-10 px-4"
			onClick={() => onChange({ task: newTask() })}
			type="button"
			variant="secondary"
		>
			Pick a new task
		</Button>
	);
}

export function RoundField({
	error,
	id,
	index,
	last,
	onChange,
	onRemove,
	onToggle,
	open,
	options,
	problem,
	round,
	zone,
}: {
	/** What stopped the last save, under the row. */
	error: ReactNode;
	id: string;
	index: number;
	/** The final. */
	last: boolean;
	onChange: (patch: Partial<RoundDraft>) => void;
	/** null: the round has to stay. */
	onRemove: (() => void) | null;
	onToggle: () => void;
	open: boolean;
	/** null while they load. */
	options: PlayerContractOptions | null;
	problem: string | null;
	round: RoundDraft;
	zone: string;
}) {
	const own = useId();
	const n = index + 1;
	const text = (
		<>
			<span className="text-muted-foreground text-sm tabular-nums">{n}.</span>
			<span className="min-w-0 flex-1">
				<RoundText
					last={last}
					problem={error ? null : problem}
					round={round}
					zone={zone}
				/>
			</span>
		</>
	);
	if (round.opened) {
		return <li className="flex gap-3 rounded-lg bg-tint p-3">{text}</li>;
	}
	return (
		<li className="rounded-lg bg-tint" id={id} tabIndex={-1}>
			<div className="flex items-start gap-1 p-1.5">
				<button
					aria-controls={`${own}-edit`}
					aria-expanded={open}
					className="flex min-w-0 flex-1 gap-3 rounded-md p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onToggle}
					type="button"
				>
					{text}
					<ChevronDownIcon
						aria-hidden="true"
						className={cn(
							"size-4 shrink-0 text-muted-foreground",
							open && "rotate-180"
						)}
					/>
				</button>
				{onRemove ? (
					<Button
						aria-label={`Remove round ${n}`}
						className="pointer-coarse:size-11"
						onClick={onRemove}
						size="icon-sm"
						type="button"
						variant="ghost"
					>
						<XIcon />
					</Button>
				) : null}
			</div>
			{error ? <div className="px-3 pb-3">{error}</div> : null}
			{open ? (
				<div className="space-y-4 px-3 pb-3" id={`${own}-edit`}>
					<Field>
						<FieldLabel htmlFor={`${own}-name`}>Name of the round</FieldLabel>
						<Input
							autoComplete="off"
							id={`${own}-name`}
							maxLength={TOURNAMENT_LIMITS.roundNameMax}
							onChange={(e) => onChange({ name: e.target.value })}
							value={round.name}
						/>
					</Field>
					<div className="grid gap-4 sm:grid-cols-2">
						<ZonedDateTimeField
							{...NO_ERROR}
							id={`${own}-starts`}
							label="Starts"
							onChange={(startsAt) => onChange({ startsAt })}
							quick={[]}
							showUtc
							value={round.startsAt}
							zone={zone}
						/>
						<ZonedDateTimeField
							{...NO_ERROR}
							id={`${own}-ends`}
							label="Ends"
							onChange={(endsAt) => onChange({ endsAt })}
							quick={[2, 3].map((days) => ({
								hint: `${days} days after the round starts`,
								label: `${days} days`,
								value: () => shiftInput(round.startsAt, days * DAY_MS),
							}))}
							showUtc
							value={round.endsAt}
							zone={zone}
						/>
					</div>
					<RoundTask
						hours={roundHours(round, zone)}
						index={index}
						onChange={onChange}
						options={options}
						round={round}
					/>
					{last ? (
						<p className="text-muted-foreground text-sm">
							This is the final: first place wins the tournament.
						</p>
					) : (
						<Field>
							<FieldLabel htmlFor={`${own}-keep`}>
								Players who can go on
							</FieldLabel>
							<Input
								className="w-32 tabular-nums"
								id={`${own}-keep`}
								inputMode="numeric"
								maxLength={6}
								onChange={(e) =>
									onChange({ keep: e.target.value.replace(NOT_DIGIT, "") })
								}
								value={round.keep}
							/>
							<FieldDescription>
								0 lets everyone who finishes go on. In a small round a number
								never lets more than half go on, and at least two players always
								do.
							</FieldDescription>
						</Field>
					)}
				</div>
			) : null}
		</li>
	);
}
