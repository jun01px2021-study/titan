"use client";

import type {
	PlayerReturnDay,
	PlayerSegment,
} from "@hype/contracts/player-return";
import { Button } from "@hype/ui/components/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useState } from "react";

import { formatUtcDate } from "@/lib/utc";

import { Panel } from "../kit/surface";
import { ShareText } from "./summary";
import { dayShare, STEP_LABELS, STEPS, type Step, secondsText } from "./totals";

const PAGE = 31;

interface DaysProps {
	days: readonly PlayerReturnDay[];
	segment: PlayerSegment;
}

/** One step of one day; a number that can still rise says so. */
function StepCell({
	day,
	segment,
	step,
}: {
	day: PlayerReturnDay;
	segment: PlayerSegment;
	step: Step;
}) {
	const share = dayShare(day, segment, step);
	return (
		<>
			<ShareText share={share} />
			{share.open ? (
				<span className="block text-muted-foreground text-xs">So far</span>
			) : null}
		</>
	);
}

/** Joins that left while loading, and the median of the others. */
function LoadCell({
	day,
	segment,
}: Omit<DaysProps, "days"> & { day: PlayerReturnDay }) {
	const { left, medianSeconds, recorded } = day.loading[segment];
	if (recorded === 0) {
		return <span className="text-muted-foreground">Not recorded</span>;
	}
	return (
		<>
			<ShareText share={{ open: false, part: left, whole: recorded }} /> left
			{medianSeconds === null ? null : (
				<span className="block text-muted-foreground text-xs">
					{secondsText(medianSeconds)} to load
				</span>
			)}
		</>
	);
}

function Rows({ days, segment }: DaysProps) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Day</TableHead>
					{STEPS.map((step) => (
						<TableHead className="text-right" key={step}>
							{STEP_LABELS[step]}
						</TableHead>
					))}
					<TableHead className="text-right">While loading</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{days.map((day) => (
					<TableRow key={day.day}>
						<TableCell className="whitespace-nowrap">
							{formatUtcDate(day.day)}
						</TableCell>
						{STEPS.map((step) => (
							<TableCell className="text-right tabular-nums" key={step}>
								<StepCell day={day} segment={segment} step={step} />
							</TableCell>
						))}
						<TableCell className="text-right tabular-nums">
							<LoadCell day={day} segment={segment} />
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

function Cards({ days, segment }: DaysProps) {
	return (
		<ul className="grid gap-2 p-2">
			{days.map((day) => (
				<li className="space-y-2 rounded-lg bg-tint p-3" key={day.day}>
					<p className="font-medium text-sm">{formatUtcDate(day.day)}</p>
					<dl className="grid @xl:grid-cols-4 grid-cols-2 gap-x-3 gap-y-2 text-sm tabular-nums">
						{STEPS.map((step) => (
							<div key={step}>
								<dt className="text-muted-foreground text-xs">
									{STEP_LABELS[step]}
								</dt>
								<dd>
									<StepCell day={day} segment={segment} step={step} />
								</dd>
							</div>
						))}
						<div>
							<dt className="text-muted-foreground text-xs">While loading</dt>
							<dd>
								<LoadCell day={day} segment={segment} />
							</dd>
						</div>
					</dl>
				</li>
			))}
		</ul>
	);
}

/**
 * Every day, newest first: a table where the page is wide enough for it, else
 * cards, so nothing scrolls sideways.
 */
export function DaysTable({ days, segment }: DaysProps) {
	const [limit, setLimit] = useState(PAGE);
	const left = days.length - limit;
	const page = { days: [...days].reverse().slice(0, limit), segment };
	return (
		<Panel className="@container" flush>
			<div className="@5xl:block hidden">
				<Rows {...page} />
			</div>
			<div className="@5xl:hidden">
				<Cards {...page} />
			</div>
			{left > 0 ? (
				<div className="flex justify-center p-3">
					<Button
						className="h-10 px-4"
						onClick={() => setLimit(limit + PAGE)}
						variant="secondary"
					>
						Show more ({left} left)
					</Button>
				</div>
			) : null}
		</Panel>
	);
}
