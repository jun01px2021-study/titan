"use client";

import { Button } from "@hype/ui/components/button";
import { SparklesIcon } from "lucide-react";

import { SliderRow } from "@/components/workshop/designer/cut-controls";
import {
	clampSelection,
	formatClock,
	setSelectionLength,
} from "@/lib/audio/selection";

import type { StudioCut } from "./use-cut";

const seconds = (ms: number) => ms / 1000;
const clock = (ms: number) => formatClock(seconds(ms));

function statusOf({ cut, finding, limits }: StudioCut, oneFrame: boolean) {
	if (finding) {
		return "Finding the best part";
	}
	return oneFrame
		? `The frame at ${clock(cut.start)}`
		: `${clock(cut.start)} to ${clock(cut.start + cut.length)} of ${clock(limits.total)}`;
}

/** Where the cut starts and how long it is, or the one moment to take. */
export function CutRange({
	control,
	oneFrame = false,
}: {
	control: StudioCut;
	/** Only the first moment of the cut is used. */
	oneFrame?: boolean;
}) {
	const { change, cut, find, finding, limits } = control;
	const longest = Math.min(limits.max, limits.total);
	const lastStart = oneFrame ? limits.total : limits.total - cut.length;
	const move = (start: number) =>
		change(
			oneFrame
				? { length: cut.length, start: Math.round(start * 1000) }
				: clampSelection({ length: cut.length, start: start * 1000 }, limits)
		);
	return (
		<div className="grid gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm tabular-nums" role="status">
					{statusOf(control, oneFrame)}
				</p>
				{oneFrame ? null : (
					<Button
						busy={finding}
						onClick={find}
						size="sm"
						type="button"
						variant="outline"
					>
						<SparklesIcon aria-hidden />
						Cut it for me
					</Button>
				)}
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				{lastStart > 0 ? (
					<SliderRow
						label={oneFrame ? "Moment" : "Start"}
						max={seconds(lastStart)}
						onChange={move}
						step={0.05}
						unit="s"
						value={seconds(Math.min(cut.start, lastStart))}
					/>
				) : null}
				{oneFrame || longest <= limits.min ? null : (
					<SliderRow
						label="Length"
						max={seconds(longest)}
						min={seconds(limits.min)}
						onChange={(length) =>
							change(setSelectionLength(cut, length * 1000, limits))
						}
						step={0.05}
						unit="s"
						value={seconds(cut.length)}
					/>
				)}
			</div>
		</div>
	);
}
