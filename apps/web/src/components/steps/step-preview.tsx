"use client";

import { Button } from "@hype/ui/components/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@hype/ui/components/sheet";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { ChevronLeftIcon, ChevronRightIcon, TrophyIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useRef, useState } from "react";

import { LocalTime } from "@/components/contracts-hub/hub-clock";
import { FillBar } from "@/components/contracts-hub/task-bar";
import { ClassIcon } from "@/components/core/class-icon";
import { formatNumberFull } from "@/lib/format";

import { StepMarker } from "./step-marker";
import { STATE_WORDS, type StepView } from "./step-model";

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="space-y-1.5">
			<h3 className="font-medium text-muted-foreground text-xs">{title}</h3>
			{children}
		</section>
	);
}

/** The sheet's heading: where the step sits, its marker, title and state. */
function StepHead({
	step,
	n,
	heading,
	place,
}: {
	step: StepView;
	n: number;
	heading: string;
	place: string;
}) {
	return (
		<SheetHeader className="pr-12">
			<p className="text-muted-foreground text-xs">
				{heading} · {place}
			</p>
			<div className="flex items-start gap-3 pt-1">
				<StepMarker
					goal={step.goal}
					n={n}
					progress={step.progress}
					state={step.state}
				/>
				<div className="min-w-0 flex-1 space-y-0.5">
					<SheetTitle className="flex items-start gap-1.5">
						{step.classes.map((c) => (
							<ClassIcon
								key={c}
								named={step.title !== step.sentence}
								tfClass={c}
							/>
						))}
						<span className="min-w-0">{step.title}</span>
					</SheetTitle>
					<SheetDescription>
						{STATE_WORDS[step.state][0]?.toUpperCase()}
						{STATE_WORDS[step.state].slice(1)}
						{step.goal > 0 && step.state !== "locked"
							? ` · ${formatNumberFull(Math.min(step.progress, step.goal))} of ${formatNumberFull(step.goal)}`
							: ""}
					</SheetDescription>
				</div>
			</div>
		</SheetHeader>
	);
}

/** What to do, the rules, the time rule and the reward of one step. */
function StepBody({
	step,
	limit,
	nowMs,
	children,
}: {
	step: StepView;
	limit?: ReactNode;
	nowMs: number;
	children?: ReactNode;
}) {
	const detail = step.detail.trim();
	return (
		<div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-2">
			{step.state === "current" && step.goal > 1 ? (
				<FillBar label={step.title} max={step.goal} value={step.progress} />
			) : null}
			<Section title="What to do">
				<p className="whitespace-pre-line">{step.sentence}</p>
				{detail && detail !== step.sentence ? (
					<p className="whitespace-pre-line text-muted-foreground">{detail}</p>
				) : null}
			</Section>
			{step.notes.length > 0 ? (
				<Section title="Rules">
					<ul className="list-disc space-y-0.5 pl-4">
						{step.notes.map((note) => (
							<li key={note}>{note}</li>
						))}
					</ul>
				</Section>
			) : null}
			{step.unlockAt || limit ? (
				<Section title="Time">
					{step.unlockAt ? (
						<p>
							Opens <LocalTime date={step.unlockAt} nowMs={nowMs} />
						</p>
					) : null}
					{limit ? <div>{limit}</div> : null}
				</Section>
			) : null}
			<Section title="Reward for this step">
				{step.rewardLarge ?? (
					<p className="text-muted-foreground">
						No reward of its own; it counts toward the bonus.
					</p>
				)}
			</Section>
			{children}
		</div>
	);
}

/**
 * One step up close: what to do, its map, class and mode rules, the time
 * rule and what it pays. Previous and next walk the other steps, locked ones
 * too, so a player can read ahead. The step's leaderboard opens in the same
 * sheet, with a way back (#1740). A 420 px sheet from the right on wide
 * screens, a bottom drawer on phones (titan#1329).
 */
export function StepPreview({
	steps,
	index,
	onIndex,
	ordered,
	heading,
	limit,
	accent,
	nowMs,
	leaderboard,
}: {
	steps: StepView[];
	/** The step open now; null: closed. */
	index: number | null;
	onIndex: (index: number | null) => void;
	ordered: boolean;
	heading: string;
	limit?: ReactNode;
	accent: string;
	nowMs: number;
	/** The leaderboard of a step; null when it has none. */
	leaderboard?: (index: number) => ReactNode;
}) {
	const phone = useIsMobile();
	const popupRef = useRef<HTMLDivElement>(null);
	const [boardOpen, setBoardOpen] = useState(false);
	/** Step or leaderboard. The button pressed goes, so the sheet takes focus. */
	const turnTo = (showBoard: boolean) => {
		setBoardOpen(showBoard);
		popupRef.current?.focus();
	};
	const step = index === null ? null : (steps[index] ?? null);
	const n = (index ?? 0) + 1;
	const total = steps.length;
	const board = index === null ? null : leaderboard?.(index);
	const place = ordered ? `Step ${n} of ${total}` : `${n} of ${total}`;
	return (
		<Sheet
			onOpenChange={(open) => {
				if (!open) {
					setBoardOpen(false);
					onIndex(null);
				}
			}}
			open={step !== null}
		>
			<SheetContent
				className="gap-0 outline-none data-[side=right]:w-[calc(100%-2*var(--sheet-gap))] data-[side=right]:sm:max-w-[420px]"
				// Focus the sheet itself. The first control inside is the reward,
				// and focus opens its item card over the whole step.
				initialFocus={popupRef}
				ref={popupRef}
				side={phone ? "bottom" : "right"}
				style={{ "--kind": accent, "--step": accent } as CSSProperties}
			>
				{step ? (
					<StepHead heading={heading} n={n} place={place} step={step} />
				) : null}
				{step && boardOpen ? (
					<>
						<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
							<Section title="Leaderboard">{board}</Section>
						</div>
						<SheetFooter className="mt-0 flex-row">
							<Button onClick={() => turnTo(false)} variant="outline">
								<ChevronLeftIcon aria-hidden="true" />
								Back to step
							</Button>
						</SheetFooter>
					</>
				) : null}
				{step && !boardOpen ? (
					<>
						<StepBody limit={limit} nowMs={nowMs} step={step}>
							{board ? (
								<Button onClick={() => turnTo(true)} size="sm" variant="ghost">
									<TrophyIcon aria-hidden="true" />
									Leaderboard
								</Button>
							) : null}
						</StepBody>
						<SheetFooter className="mt-0 flex-row justify-between">
							<Button
								disabled={n <= 1}
								onClick={() => onIndex(n - 2)}
								variant="outline"
							>
								<ChevronLeftIcon aria-hidden="true" />
								Previous
								<span className="sr-only"> step</span>
							</Button>
							<Button
								disabled={n >= total}
								onClick={() => onIndex(n)}
								variant="outline"
							>
								Next
								<span className="sr-only"> step</span>
								<ChevronRightIcon aria-hidden="true" />
							</Button>
						</SheetFooter>
					</>
				) : null}
			</SheetContent>
		</Sheet>
	);
}
