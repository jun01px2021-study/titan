"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { normalizeQuality } from "@hype/contracts/items";
import type {
	SantaPaper,
	SantaParcelItem,
	SantaPerson,
} from "@hype/contracts/secret-santa";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { Share2Icon } from "lucide-react";
import type { CSSProperties } from "react";
import { ItemImg, itemFrame } from "@/components/items/item-image";
import { fromBasic } from "@/components/items/preview/preview-from";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { rewardColour } from "@/components/xmas/gift-3d/reward-colour";
import { steamIdOfHref } from "@/lib/profile-href";
import { toast } from "@/lib/toast";

import { PersonLine } from "./person-line";

/** A gift once it is open: what the opening sequence shows. */
export interface OpenedGift {
	card: string | null;
	items: SantaParcelItem[];
	paper: SantaPaper;
	santa: SantaPerson | null;
}

/** The same colour as the light in the box, TF2 qualities included. */
const qualityStyle = (quality: string) =>
	({ "--q": rewardColour(quality) }) as CSSProperties;

/** The item's art in its quality frame. */
export function ItemArt({
	item,
	className,
	size = 96,
}: {
	item: SantaParcelItem;
	className?: string;
	size?: number;
}) {
	return (
		<span
			className={cn(
				"item-frame flex aspect-square items-center justify-center overflow-hidden rounded-xl",
				className
			)}
			{...itemFrame(item.quality)}
		>
			<ItemImg
				alt={`${item.quality} ${plainText(item.name)}`}
				className="p-1.5"
				image={item.image}
				preview={fromBasic(item)}
				quality={item.quality}
				size={size}
			/>
		</span>
	);
}

/**
 * One item rising out of the parcel: big, lit in its quality colour, named.
 * `artless`: the 3D parcel shows the item itself (#1261), so only its name
 * and quality, over the room the model rises into.
 */
export function ItemRise({
	item,
	artless = false,
}: {
	item: SantaParcelItem;
	artless?: boolean;
}) {
	if (artless) {
		return (
			<div
				className="sd-rise-item flex w-40 flex-col items-center text-center sm:w-48"
				style={qualityStyle(item.quality)}
			>
				<p className="line-clamp-2 font-bold text-base leading-tight sm:text-lg">
					<ColouredText text={item.name} />
				</p>
				<p className="sd-quality mt-1 font-semibold text-xs uppercase tracking-[0.16em]">
					{normalizeQuality(item.quality) ?? item.quality}
				</p>
				<span aria-hidden="true" className="h-16 sm:h-20" />
			</div>
		);
	}
	return (
		<div
			className="sd-rise-item flex w-40 flex-col items-center text-center sm:w-48"
			style={qualityStyle(item.quality)}
		>
			<span className="relative w-28 sm:w-36">
				<span aria-hidden="true" className="sd-halo" />
				<ItemArt className="relative" item={item} size={160} />
			</span>
			<p className="mt-3 line-clamp-2 font-bold text-base leading-tight sm:text-lg">
				<ColouredText text={item.name} />
			</p>
			<p className="sd-quality mt-1 font-semibold text-xs uppercase tracking-[0.16em]">
				{normalizeQuality(item.quality) ?? item.quality}
			</p>
		</div>
	);
}

/** The items already out, in a row at the top of the stage. */
export function ItemTray({
	items,
	count,
}: {
	items: SantaParcelItem[];
	count: number;
}) {
	if (count === 0) {
		return null;
	}
	return (
		<ul className="flex flex-wrap justify-center gap-2">
			{items.slice(0, count).map((item) => (
				<li
					className="sd-tray-pop w-11 sm:w-14"
					key={item.id}
					style={qualityStyle(item.quality)}
				>
					<ItemArt item={item} size={56} />
				</li>
			))}
		</ul>
	);
}

/** The sender, revealed: picture, name and the card they wrote. */
export function SenderReveal({
	santa,
	card,
}: {
	santa: SantaPerson | null;
	card: string | null;
}) {
	const steamId = steamIdOfHref(santa?.profileHref);
	return (
		<div className="sd-sender-in flex max-w-sm flex-col items-center px-4 text-center">
			<p className="sd-desk-soft font-semibold text-sm">
				{santa ? "Your Secret Santa was" : "From your Secret Santa"}
			</p>
			{santa ? (
				<>
					<PlayerPicture
						className="mt-3 size-20 ring-4 ring-[var(--sd-ribbon)]"
						player={{ avatar: santa.avatar, name: santa.name, steamId }}
					/>
					<div className="mt-2 flex max-w-full items-center justify-center gap-2">
						<p className="min-w-0 break-words font-display font-extrabold text-3xl uppercase leading-none">
							{santa.name}
						</p>
						<PlayerLevel steamId={steamId} />
					</div>
				</>
			) : null}
			{card ? (
				<blockquote className="sd-sheet mt-4 line-clamp-4 whitespace-pre-wrap rounded-xl px-4 pt-4 pb-3 text-left font-medium text-sm">
					{card}
				</blockquote>
			) : null}
		</div>
	);
}

/**
 * The end of the opening, laid out to be screenshotted: who the Santa was,
 * every item with its name, the card, and where it happened.
 */
export function GiftSummary({
	gift,
	year,
}: {
	gift: OpenedGift;
	year: number;
}) {
	return (
		<div className="sd-fade-in flex flex-col items-center gap-5 px-4 py-7 text-center sm:px-8 sm:py-9">
			<div>
				<p className="sd-desk-soft font-bold text-[11px] uppercase tracking-[0.18em]">
					titan.tf Secret Santa {year}
				</p>
				<p className="mt-1 font-display font-extrabold text-[clamp(2rem,8vw,3rem)] uppercase leading-[0.9]">
					Merry Christmas
				</p>
			</div>
			{gift.santa ? (
				<div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
					<span className="sd-desk-soft">Your Secret Santa was</span>
					<PersonLine person={gift.santa} />
				</div>
			) : null}
			<ul className="flex flex-wrap justify-center gap-3">
				{gift.items.map((item) => (
					<li
						className="flex w-24 flex-col items-center gap-1.5 sm:w-28"
						key={item.id}
						style={qualityStyle(item.quality)}
					>
						<ItemArt className="w-full" item={item} size={112} />
						<span className="line-clamp-2 font-medium text-xs leading-tight">
							<ColouredText text={item.name} />
						</span>
					</li>
				))}
			</ul>
			{gift.card ? (
				<blockquote className="sd-sheet max-w-md whitespace-pre-wrap rounded-xl px-4 pt-4 pb-3 text-left font-medium text-sm">
					{gift.card}
				</blockquote>
			) : null}
		</div>
	);
}

/**
 * Share the moment: the device's share sheet where there is one (phones),
 * else the words and the link go to the clipboard.
 */
export function ShareGiftButton({ santa }: { santa: SantaPerson | null }) {
	const share = async () => {
		const text = santa
			? `My Secret Santa on titan.tf was ${santa.name}. Merry Christmas!`
			: "I opened my Secret Santa gift on titan.tf. Merry Christmas!";
		const url = `${window.location.origin}/secret-santa`;
		if (typeof navigator.share === "function") {
			try {
				await navigator.share({ text, title: "Secret Santa on titan.tf", url });
			} catch {
				// The player closed the share sheet: nothing to report.
			}
			return;
		}
		try {
			await navigator.clipboard.writeText(`${text} ${url}`);
			toast.success("Copied. Paste it wherever you want to share it.");
		} catch {
			toast.error("Could not copy. Take a screenshot of your gift instead.");
		}
	};
	return (
		<Button onClick={share} type="button">
			<Share2Icon />
			Share
		</Button>
	);
}
