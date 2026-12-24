"use client";

import { formatLeft } from "@hype/contracts/guilds-week";
import {
	PAGE_KINDS,
	type PageFact,
	type PageTarget,
	type ShownPage,
} from "@hype/contracts/page-mentions";
import { Progress } from "@hype/ui/components/progress";
import type { Route } from "next";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";

import {
	CurrencyAmount,
	CurrencyText,
} from "@/components/core/currency-amount";
import { GuildEmblem } from "@/components/guilds/emblem";
import { PlainTile } from "@/components/items/plain-tile";
import { SKULLET_BLOCK, SkeletonOf } from "@/components/site/skullet";
import { itemSlots } from "@/lib/item-slots";
import { platform } from "@/lib/platform";

import { PAGE_ICONS, usePageCard } from "./page-name";

const TICK_MS = 30_000;
const MINUTE_MS = 60_000;
/** The picture's side, in CSS pixels. */
const PICTURE = 88;
const FRAME = "size-[88px] shrink-0";
/** As tall as the card: a narrow one has more lines than the picture. */
const SIDE = "min-h-[88px] w-[88px] shrink-0 bg-muted";

/** Layout only: a typical card while the real one loads. */
const SAMPLE: ShownPage = {
	action: "View",
	facts: [
		{ label: "Prize", value: "An item with a name" },
		{ label: "Entries", value: "120" },
	],
	href: "/",
	image: null,
	item: null,
	kind: "giveaway",
	progress: null,
	ref: "0",
	state: "shown",
	time: null,
	title: "The name of the page",
};

/** What each moment reads once it has passed. */
const PASSED: Readonly<
	Record<NonNullable<ShownPage["time"]>["label"], string>
> = { Ends: "Ended", Opens: "Open now", Starts: "On now" };

/** "Ends in 3 h 5 min", kept up to date while it is on screen. */
function TimeLeft({ at, label }: NonNullable<ShownPage["time"]>) {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(id);
	}, []);
	const left = Date.parse(at) - now;
	if (left <= 0) {
		return PASSED[label];
	}
	return `${label} in ${formatLeft(Math.max(left, MINUTE_MS))}`;
}

/** The item in its frame, the page's own picture, or the icon of its kind. */
function CardPicture({ card, sample }: { card: ShownPage; sample: boolean }) {
	const [broken, setBroken] = useState(false);
	if (sample) {
		return <div className={FRAME} {...SKULLET_BLOCK} />;
	}
	const { guild, image, item } = card;
	if (item) {
		const shown = { ...item, href: card.href };
		const Tile = itemSlots()?.Tile;
		return (
			<div className={`${FRAME} p-2`}>
				{Tile ? (
					<Suspense
						fallback={<PlainTile item={shown} picture={false} size={PICTURE} />}
					>
						<Tile {...shown} size={PICTURE} />
					</Suspense>
				) : (
					<PlainTile item={shown} size={PICTURE} />
				)}
			</div>
		);
	}
	if (image && !broken) {
		return (
			<div className={`${SIDE} relative`}>
				{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction */}
				{/* biome-ignore lint/performance/noImgElement: the launcher has no image loader */}
				<img
					alt=""
					className="absolute inset-0 size-full object-cover"
					decoding="async"
					height={PICTURE}
					loading="lazy"
					onError={() => setBroken(true)}
					referrerPolicy="no-referrer"
					src={image.startsWith("/") ? `${platform().origin()}${image}` : image}
					width={PICTURE}
				/>
			</div>
		);
	}
	if (guild) {
		return (
			<div className={`${SIDE} flex items-center justify-center`}>
				<GuildEmblem className="size-14" {...guild} />
			</div>
		);
	}
	const Icon = PAGE_ICONS[card.kind];
	return (
		<div
			className={`${SIDE} flex items-center justify-center text-muted-foreground`}
		>
			<Icon aria-hidden="true" className="size-7" />
		</div>
	);
}

function Fact({ cents, label, value }: PageFact) {
	return (
		<span className="min-w-0 break-words">
			{label}{" "}
			<span className="text-foreground tabular-nums">
				{cents === undefined ? (
					<CurrencyText>{value}</CurrencyText>
				) : (
					<CurrencyAmount amount={cents} currency="credits" />
				)}
			</span>
		</span>
	);
}

function OwnProgress({ done, goal }: NonNullable<ShownPage["progress"]>) {
	return (
		<div className="mt-1 flex items-center gap-2">
			<Progress
				aria-label="Your progress"
				className="min-w-0 flex-1"
				value={(done / goal) * 100}
			/>
			<span className="text-[13px] text-muted-foreground tabular-nums leading-4">
				{done} of {goal}
			</span>
		</div>
	);
}

function CardBody({ card, sample }: { card: ShownPage; sample: boolean }) {
	return (
		<Link
			className="flex max-w-xl overflow-hidden rounded-2xl bg-tint text-left outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
			href={card.href as Route}
			prefetch={false}
		>
			<CardPicture card={card} sample={sample} />
			<div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2">
				<div className="flex items-baseline justify-between gap-3 text-[13px] leading-4">
					<span className="min-w-0 text-muted-foreground">
						{PAGE_KINDS[card.kind].label}
						{card.time ? (
							<>
								{" · "}
								<TimeLeft {...card.time} />
							</>
						) : null}
					</span>
					<span className="shrink-0 font-semibold text-brand-text">
						{card.action}
					</span>
				</div>
				<span className="line-clamp-2 break-words font-medium text-[15px] text-foreground leading-5">
					{card.title}
				</span>
				<div className="flex flex-wrap gap-x-3 text-[14px] text-muted-foreground leading-5">
					{card.facts.map((fact) => (
						<Fact key={fact.label} {...fact} />
					))}
				</div>
				{card.progress ? <OwnProgress {...card.progress} /> : null}
			</div>
		</Link>
	);
}

/**
 * The live card of a mentioned page (#1757). Nothing for a page this reader
 * may not see: its pill says as much as they may know.
 */
export function PageCardView({ page }: { page: PageTarget }) {
	const { data, isError } = usePageCard(page);
	if (isError || (data && data.state !== "shown")) {
		return null;
	}
	return (
		<SkeletonOf data={data} label="Loading the card" sample={SAMPLE}>
			{(card, sample) => <CardBody card={card} sample={sample} />}
		</SkeletonOf>
	);
}
