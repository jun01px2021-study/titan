import type { StaffVotePerson } from "@hype/contracts/staff-votes";
import { RadioGroupItem } from "@hype/ui/components/radio-group";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { Person } from "./person";

// The parts every staff vote shows the same way: ban reviews and Workshop
// reviews.

/** One answer of a vote or a decision, inside a RadioGroup. */
export function VoteChoice({
	id,
	value,
	title,
	disabled = false,
	children,
}: {
	id: string;
	value: string;
	title: string;
	disabled?: boolean;
	children: ReactNode;
}) {
	return (
		<label
			className={cn(
				"flex gap-3 rounded-xl bg-tint px-3.5 py-3 has-data-checked:bg-tint-strong",
				disabled ? "opacity-60" : "cursor-pointer"
			)}
			htmlFor={id}
		>
			<RadioGroupItem
				className="mt-0.5"
				disabled={disabled}
				id={id}
				value={value}
			/>
			<span className="min-w-0">
				<span className="block font-medium text-sm">{title}</span>
				<span className="block text-muted-foreground text-xs">{children}</span>
			</span>
		</label>
	);
}

/** Votes of one side against the number it needs. */
export function VoteSide({
	label,
	count,
	required,
	tone,
}: {
	label: string;
	count: number;
	required: number;
	tone: string;
}) {
	const share = Math.min(100, Math.round((count / required) * 100));
	return (
		<div className="grid gap-1">
			<div className="flex items-baseline justify-between gap-3 text-sm">
				<span>{label}</span>
				<span className="text-muted-foreground tabular-nums">
					{count} of {required}
				</span>
			</div>
			<div
				aria-hidden
				className="h-1.5 overflow-hidden rounded-full bg-tint-strong"
			>
				<div
					className={cn("h-full rounded-full", tone)}
					style={{ width: `${share}%` }}
				/>
			</div>
		</div>
	);
}

/** Staff who still have to vote; nothing when everyone has. */
export function StillToVote({ people }: { people: StaffVotePerson[] }) {
	if (people.length === 0) {
		return null;
	}
	return (
		<div className="mt-4 grid gap-2">
			<p className="text-muted-foreground text-xs">
				Still to vote ({people.length})
			</p>
			<ul className="grid gap-2">
				{people.map((p) => (
					<li key={p.id}>
						<Person
							avatar={p.avatar}
							id={p.id}
							name={p.name}
							size="sm"
							steamId={p.steamId}
						/>
					</li>
				))}
			</ul>
		</div>
	);
}
