"use client";

import type { BulkJob, BulkKind } from "@hype/contracts/bulk-jobs";
import { Progress } from "@hype/ui/components/progress";
import {
	ToastCard,
	type ToastTone,
	toastActionClass,
} from "@hype/ui/components/toast-card";
import {
	DicesIcon,
	LayersIcon,
	type LucideIcon,
	PackageOpenIcon,
	ScrollTextIcon,
	TicketIcon,
} from "lucide-react";

import { bulkPercent, isRunning } from "./bulk-model";
import { bulkNote, bulkTitle } from "./bulk-words";

const ICONS: Record<BulkKind, LucideIcon> = {
	cards: LayersIcon,
	chests: PackageOpenIcon,
	contracts: ScrollTextIcon,
	lottery: TicketIcon,
	safe: DicesIcon,
};

/** More would cover a phone; the next result shows once one was looked at. */
const MAX_ROWS = 3;

function toneOf(job: BulkJob): ToastTone {
	if (isRunning(job)) {
		return job.retrying ? "warning" : "info";
	}
	return job.done > 0 ? "success" : "warning";
}

function JobRow({
	job,
	onSee,
	onStop,
}: {
	job: BulkJob;
	onSee: (id: string) => void;
	onStop: (id: string) => void;
}) {
	const Icon = ICONS[job.kind];
	const running = isRunning(job);
	const title = bulkTitle(job);
	return (
		// A screen reader is told how it ended, not every step of the counter.
		<div aria-live={running ? "off" : undefined} className="relative">
			<ToastCard
				action={
					running ? (
						<button
							aria-label={`Stop: ${title}`}
							className={`${toastActionClass} disabled:opacity-60`}
							disabled={job.stopping}
							onClick={() => onStop(job.id)}
							type="button"
						>
							{job.stopping ? "Stopping…" : "Stop"}
						</button>
					) : (
						<button
							className={toastActionClass}
							onClick={() => onSee(job.id)}
							type="button"
						>
							See result
						</button>
					)
				}
				badge={<Icon />}
				className={running ? "pb-5!" : undefined}
				description={bulkNote(job)}
				title={<span className="tabular-nums">{title}</span>}
				tone={toneOf(job)}
			/>
			{/* Under the text, in the card's own (inverted) colours. */}
			{running ? (
				<Progress
					aria-label={title}
					className="absolute right-5 bottom-2.5 left-[3.625rem] **:data-[slot=progress-indicator]:bg-background **:data-[slot=progress-track]:bg-background/25"
					value={bulkPercent(job)}
				/>
			) : null}
		</div>
	);
}

/**
 * The one toast of all bulk jobs (#1721): a row per job, with Stop while it
 * runs and "See result" until the player looked at it. It is drawn by the
 * Toaster, so it gets everything it needs from the host.
 */
export function BulkToast({
	jobs,
	onSee,
	onStop,
}: {
	jobs: readonly BulkJob[];
	onSee: (id: string) => void;
	onStop: (id: string) => void;
}) {
	return (
		<div className="flex w-full flex-col gap-2">
			{jobs.slice(0, MAX_ROWS).map((job) => (
				<JobRow job={job} key={job.id} onSee={onSee} onStop={onStop} />
			))}
		</div>
	);
}
