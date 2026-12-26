"use client";

import type {
	JoinLoading,
	PlayerReturn,
	PlayerSegment,
} from "@hype/contracts/player-return";

import { Num } from "@/components/core/num";
import { countLabel } from "@/lib/format";

import { Panel, PanelTitle } from "../kit/surface";
import {
	percentOf,
	periodTotals,
	SEGMENT_LABELS,
	type Share,
	STEP_LABELS,
	type StepTotal,
	secondsText,
} from "./totals";

const SEGMENT_HINTS: Record<PlayerSegment, string> = {
	new: "No join on record before that day",
	returning: "Joined before that day",
};

/** The percent with its count, or the count alone for a small group. */
export function ShareText({ share }: { share: Share }) {
	const percent = percentOf(share);
	const { part, whole } = share;
	if (whole === null) {
		return (
			<span className="font-medium">
				<Num value={part} />
			</span>
		);
	}
	const count = (
		<>
			<Num value={part} /> of <Num value={whole} />
		</>
	);
	return percent ? (
		<>
			<span className="font-medium">{percent}</span>{" "}
			<span className="whitespace-nowrap text-muted-foreground text-xs">
				{count}
			</span>
		</>
	) : (
		<span className="whitespace-nowrap">{count}</span>
	);
}

/** How much of the first step is left, as a bar. */
function StepBar({ total }: { total: StepTotal }) {
	const { part, whole } = total;
	const width = whole === null ? 100 : (part / Math.max(1, whole)) * 100;
	return (
		<div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-tint-strong">
			<div
				className="h-full rounded-full bg-brand"
				style={{ width: `${width}%` }}
			/>
		</div>
	);
}

function StepLine({ allDays, total }: { allDays: number; total: StepTotal }) {
	const { days, step } = total;
	if (days === 0) {
		return (
			<li className="text-sm">
				<div className="flex items-baseline justify-between gap-3">
					<span>{STEP_LABELS[step]}</span>
					<span className="text-muted-foreground">Not known yet</span>
				</div>
			</li>
		);
	}
	return (
		<li className="text-sm">
			<div className="flex items-baseline justify-between gap-3">
				<span>
					{STEP_LABELS[step]}
					{days < allDays ? (
						<span className="text-muted-foreground text-xs">
							{" "}
							({countLabel(days, "day")})
						</span>
					) : null}
				</span>
				<span className="text-right tabular-nums">
					<ShareText share={total} />
				</span>
			</div>
			<StepBar total={total} />
		</li>
	);
}

/** The path of new and of returning players over the whole period. */
export function PathPanels({ data }: { data: PlayerReturn }) {
	return (
		<div className="grid gap-3 lg:grid-cols-2">
			{(["new", "returning"] as const).map((segment) => (
				<Panel key={segment}>
					<PanelTitle
						hint={SEGMENT_HINTS[segment]}
						title={SEGMENT_LABELS[segment]}
					/>
					<ul className="mt-4 space-y-3">
						{periodTotals(data.days, segment).map((total) => (
							<StepLine
								allDays={data.days.length}
								key={total.step}
								total={total}
							/>
						))}
					</ul>
				</Panel>
			))}
		</div>
	);
}

const leftShare = ({ left, recorded }: JoinLoading): Share => ({
	open: false,
	part: left,
	whole: recorded,
});

/** Joins that ended while loading, and the median time to get in. */
export function LoadingPanels({ loading }: Pick<PlayerReturn, "loading">) {
	return (
		<div className="grid gap-3 lg:grid-cols-2">
			{(["new", "returning"] as const).map((segment) => {
				const joins = loading[segment];
				return (
					<Panel key={segment}>
						<PanelTitle title={SEGMENT_LABELS[segment]} />
						{joins.recorded === 0 ? (
							<p className="mt-3 text-muted-foreground text-sm">
								No join with a recorded load time in this choice.
							</p>
						) : (
							<dl className="mt-3 grid grid-cols-2 gap-3 text-sm tabular-nums">
								<div>
									<dt className="text-muted-foreground text-xs">
										Left while loading
									</dt>
									<dd>
										<ShareText share={leftShare(joins)} />
									</dd>
								</div>
								<div>
									<dt className="text-muted-foreground text-xs">
										Median load time
									</dt>
									<dd className="font-medium">
										{joins.medianSeconds === null
											? "Not known"
											: secondsText(joins.medianSeconds)}
									</dd>
								</div>
							</dl>
						)}
					</Panel>
				);
			})}
		</div>
	);
}
