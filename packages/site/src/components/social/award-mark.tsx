"use client";

import {
	AWARDS,
	type AwardCount,
	type AwardId,
	awardOf,
	awardTotal,
} from "@hype/contracts/awards";
import { cn } from "@hype/ui/lib/utils";
import {
	LaughIcon,
	LifeBuoyIcon,
	LightbulbIcon,
	type LucideIcon,
	ThumbsUpIcon,
	TrophyIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { Num } from "@/components/core/num";

const ICONS: Record<AwardId, LucideIcon> = {
	brilliant: LightbulbIcon,
	funny: LaughIcon,
	helpful: LifeBuoyIcon,
	legendary: TrophyIcon,
	nice: ThumbsUpIcon,
};

/** The picture of one award; its name always stands beside it or in a label. */
export function AwardIcon({
	award,
	className,
}: {
	award: AwardId;
	className?: string;
}) {
	const Icon = ICONS[award];
	return <Icon aria-hidden className={className} />;
}

/** "Awards: 2 Nice, 1 Legendary", for screen readers and the tooltip. */
const awardWords = (awards: readonly AwardCount[]): string =>
	`Awards: ${awards
		.map(({ award, count }) => `${count} ${awardOf(award)?.name ?? award}`)
		.join(", ")}`;

/* Who gave them: a chunk of its own, loaded on the first press. */
const loadGivers = () => import("./award-givers-dialog");
const AwardGiversDialog = dynamic(
	() => loadGivers().then((m) => m.AwardGiversDialog),
	{ ssr: false }
);
const preloadGivers = preloadChunk(loadGivers);

/**
 * The awards of a post or a forum thread (#172), each with its count, as one
 * button that opens who gave them. Nothing without an award.
 */
export function AwardBadges({
	address,
	awards,
	className,
}: {
	/** The API address of the post or thread, without a slash at the end. */
	address: string;
	awards: readonly AwardCount[] | undefined;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	if (!awards?.length) {
		return null;
	}
	const words = awardWords(awards);
	return (
		<>
			<button
				aria-expanded={open}
				aria-haspopup="dialog"
				aria-label={`${words}. See who gave them`}
				className={cn(
					"relative flex w-fit max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
					className
				)}
				data-tap=""
				onClick={() => setOpen(true)}
				onFocus={preloadGivers}
				onPointerEnter={preloadGivers}
				title={words}
				type="button"
			>
				{awards.map(({ award, count }) => (
					<span
						className="inline-flex h-7 items-center gap-1.5 rounded-full bg-tint px-2.5 font-medium text-xs tabular-nums"
						key={award}
					>
						<AwardIcon award={award} className="size-4" />
						<Num value={count} />
					</span>
				))}
			</button>
			{mounted ? (
				<AwardGiversDialog
					address={address}
					onOpenChange={setOpen}
					open={open}
				/>
			) : null}
		</>
	);
}

/** All awards of a listed thread as one small number, nothing without one. */
export function AwardTotal({
	awards,
}: {
	awards: readonly AwardCount[] | undefined;
}) {
	// The dearest one it has stands for them all.
	const top = AWARDS.findLast(({ id }) =>
		awards?.some(({ award }) => award === id)
	);
	if (!(awards && top)) {
		return null;
	}
	const words = awardWords(awards);
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1 tabular-nums"
			title={words}
		>
			<AwardIcon award={top.id} className="size-3.5" />
			<span aria-hidden>
				<Num value={awardTotal(awards)} />
			</span>
			<span className="sr-only">{words}</span>
		</span>
	);
}
