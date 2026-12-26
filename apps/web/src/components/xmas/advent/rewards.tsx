"use client";

import type { AdventDoor, AdventRewardView } from "@hype/contracts/advent";
import { cn } from "@hype/ui/lib/utils";
import { AwardIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

import { PlusCrest } from "@/components/commerce/plus-crest";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { WearButton } from "@/components/flair/wear-button";
import { ItemActButton } from "@/components/inventory/item-act-button";
import { ItemTile } from "@/components/items/item-tile";

import { utcDayLabel } from "../shared/season";
import { rewardHelp, rewardListText, rewardText } from "./copy";
import { RewardWords } from "./reward-words";

const SIZES = { lg: "size-20", md: "size-14", sm: "size-11" } as const;
/** The same sides for the item tile, in CSS pixels. */
const TILE_PX = { lg: 80, md: 56, sm: 44 } as const;

/** One reward part: an item as its tile, the rest as a mark of that size. */
export function RewardArt({
	part,
	size = "md",
	className,
	tooltip,
}: {
	part: AdventRewardView;
	size?: keyof typeof SIZES;
	className?: string;
	/** False inside a link or a button (see ItemTile). */
	tooltip?: boolean;
}) {
	if (part.kind === "item") {
		return (
			<ItemTile
				className={className}
				item={{ ...part, count: part.quantity > 1 ? part.quantity : null }}
				size={TILE_PX[size]}
				tooltip={tooltip}
			/>
		);
	}
	let art: ReactNode;
	if (part.kind === "flair") {
		art = <AwardIcon aria-hidden="true" className="size-1/2" />;
	} else if (part.kind === "plus") {
		art = <PlusCrest className="size-3/4" size={40} tier="gold" />;
	} else {
		art = <CurrencyIcon className="size-3/5 scale-100" currency={part.kind} />;
	}
	return (
		<span
			className={cn(
				"flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint p-1.5",
				SIZES[size],
				className
			)}
		>
			{art}
		</span>
	);
}

/**
 * Art, name, what it does and, for an item or a look, its action: one row per
 * part. Only for a reward the player has got: a look can be worn from here.
 */
export function RewardList({
	onLeave,
	parts,
	size = "md",
}: {
	/** Closes the window the list is in, before another one opens. */
	onLeave?: () => void;
	parts: readonly AdventRewardView[];
	size?: keyof typeof SIZES;
}) {
	return (
		<ul className="space-y-3">
			{parts.map((part) => (
				<li className="flex items-center gap-3" key={rewardText(part)}>
					<RewardArt part={part} size={size} />
					<span className="min-w-0 flex-1">
						<span className="block font-semibold text-[15px] leading-tight">
							<RewardWords part={part} />
						</span>
						<span className="mt-0.5 block text-muted-foreground text-sm leading-snug">
							{rewardHelp(part)}
						</span>
					</span>
					{part.kind === "item" ? (
						<ItemActButton
							itemId={part.itemId}
							name={part.name}
							onLeave={onLeave}
							variant="outline"
						/>
					) : null}
					{part.kind === "flair" ? (
						<WearButton id={part.flairId} size="sm" variant="outline" />
					) : null}
				</li>
			))}
		</ul>
	);
}

/**
 * "What you have collected": one tile per opened door, in door order. The
 * tile of `landed` drops in (the reward that just left the scene) and is
 * scrolled into view inside the strip.
 */
export function CollectedStrip({
	doors,
	empty,
	landed,
	selected,
	onPick,
}: {
	doors: readonly AdventDoor[];
	/** What it says while no door is opened. */
	empty: string;
	landed: number | null;
	selected: number | null;
	onPick: (day: number) => void;
}) {
	const strip = useRef<HTMLUListElement>(null);
	useEffect(() => {
		if (landed === null) {
			return;
		}
		const list = strip.current;
		const tile = list?.querySelector<HTMLElement>(`[data-day="${landed}"]`);
		if (list && tile) {
			list.scrollLeft =
				tile.offsetLeft - list.clientWidth / 2 + tile.offsetWidth / 2;
		}
	}, [landed]);
	const opened = doors.filter((d) => d.state === "opened" && d.reward);
	if (opened.length === 0) {
		return (
			<p className="rounded-2xl bg-tint px-4 py-5 text-muted-foreground text-sm">
				{empty}
			</p>
		);
	}
	// `relative` keeps the tiles' screen reader words (absolute) inside the
	// strip. Without it they stretch the whole page on a phone, and everything
	// fixed to the screen (the reveal, the tab bar) grows with it.
	return (
		<ul
			className="relative flex gap-2 overflow-x-auto rounded-2xl bg-tint p-3"
			ref={strip}
		>
			{opened.map((door) => {
				const parts = door.reward ?? [];
				const [first] = parts;
				return (
					<li className="shrink-0" data-day={door.day} key={door.day}>
						<button
							aria-current={selected === door.day ? "true" : undefined}
							aria-label={`Door ${door.day}, ${utcDayLabel(door.date)}: ${rewardListText(parts)}`}
							className={cn(
								"flex w-24 flex-col items-center gap-1.5 rounded-xl px-2 pt-2 pb-2.5 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring",
								selected === door.day && "bg-tint-strong",
								landed === door.day && "adv-landed"
							)}
							onClick={() => onPick(door.day)}
							type="button"
						>
							<span className="relative">
								{first ? (
									<RewardArt
										className="cursor-[inherit]"
										part={first}
										size="md"
										tooltip={false}
									/>
								) : null}
								{parts.length > 1 ? (
									<span className="absolute -right-2 -bottom-1 rounded-full bg-background px-1.5 font-bold text-[11px] tabular-nums">
										+{parts.length - 1}
									</span>
								) : null}
							</span>
							<span className="font-display font-extrabold text-sm uppercase tabular-nums leading-none">
								Door {door.day}
							</span>
							<span className="line-clamp-2 text-center text-muted-foreground text-xs leading-tight">
								{first ? <RewardWords part={first} /> : null}
							</span>
						</button>
					</li>
				);
			})}
		</ul>
	);
}
