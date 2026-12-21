"use client";

import { cn } from "@hype/ui/lib/utils";
import { FlameIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ComponentProps, useState } from "react";

import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { StreakFire as BoxFire } from "@/components/streaks/streak-fire-box";
import { streakLabel, streakTier } from "@/components/streaks/streak-tiers";
import { reportClientError } from "@/lib/client-errors";

import type { StreakAuthor } from "./streak-tiers-dialog";

const loadTiersDialog = () => import("./streak-tiers-dialog");
/** Mounted at the first open (see StreakChip), so it never renders on the server. */
const StreakTiersDialog = dynamic(
	() => loadTiersDialog().then((m) => m.StreakTiersDialog),
	{ ssr: false }
);
/** Pointing at or focusing the chip starts the download before the tap. */
const preloadTiersDialog = preloadChunk(loadTiersDialog);

let fireFailureReported = false;

/** One report a page load, however many fires are on the page. */
function reportFireFailure(error: unknown) {
	if (fireFailureReported) {
		return;
	}
	fireFailureReported = true;
	reportClientError(
		error instanceof Error ? error : new Error(`Streak fire: ${String(error)}`),
		window.location.pathname
	);
}

const NO_STREAK = "No streak yet";

/**
 * The shared StreakFire (packages/site streak-fire-box.tsx), with renderer
 * failures reported once a page load.
 */
export function StreakFire(
	props: Omit<ComponentProps<typeof BoxFire>, "onFail">
) {
	return <BoxFire {...props} onFail={reportFireFailure} />;
}

/**
 * A flame and the day count in the tier colour (vephius' streak indicator).
 * Opens the tiers. With no streak it is a grey flame, "No streak yet", that
 * opens the same tiers, so the dialog is always one tap away.
 * `long` spells the count out ("12-day streak") instead of the bare number.
 */
export function StreakChip({
	days,
	author,
	long = false,
	className,
}: {
	days: number;
	/** The player, drawn with each fire in the tiers dialog. */
	author: StreakAuthor;
	long?: boolean;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const tier = streakTier(days);
	const text = tier ? streakLabel(days) : NO_STREAK;
	let shown: string | number = NO_STREAK;
	if (tier) {
		shown = long ? text : days;
	}
	return (
		<>
			<button
				aria-label={`Play streak: ${text}. Show the streak tiers`}
				className={cn(
					"streak-chip inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 font-bold text-xs tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
					className
				)}
				data-streak-tier={tier?.id ?? "zero"}
				onClick={() => setOpen(true)}
				onFocus={preloadTiersDialog}
				onPointerEnter={preloadTiersDialog}
				title={text}
				type="button"
			>
				<FlameIcon aria-hidden className="size-3.5" strokeWidth={2.5} />
				{shown}
			</button>
			{mounted ? (
				<StreakTiersDialog
					author={author}
					days={days}
					onOpenChange={setOpen}
					open={open}
				/>
			) : null}
		</>
	);
}
