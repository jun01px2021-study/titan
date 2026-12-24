import type { HuntCard, HuntCardView, HuntView } from "@hype/contracts/hunt";
import { CheckIcon } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { mapHref, prettyMap } from "@/components/servers/rotation-model";
import { PlayerLink } from "@/components/social/profile-hover";
import { formatViewerDateTime } from "@/lib/utc";

import { type CardState, cardState } from "./hunt-words";

import "./hunt.css";

/** One card: its class in Titan's own render, bright once it is found. */
function CardFace({
	card,
	image,
	name,
	state,
	yours,
}: {
	card: number;
	image: string;
	name: string;
	state: CardState;
	yours?: boolean;
}) {
	return (
		<div className="hunt-float">
			<div className="hunt-card" data-state={state}>
				<span aria-hidden="true" className="hunt-card-number">
					{card}
				</span>
				{/* biome-ignore lint/performance/noImgElement: a small still from our own public folder, already a webp at its drawn size */}
				<img
					alt=""
					className="hunt-card-art"
					decoding="async"
					height={400}
					src={`/${image}`}
					width={320}
				/>
				<span className="hunt-card-name">{name}</span>
				{yours ? (
					<span className="hunt-card-yours">
						<CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
						Yours
					</span>
				) : null}
			</div>
		</div>
	);
}

/** Who found it and where, under the card. */
function Caption({ card, state }: { card: HuntCardView; state: CardState }) {
	if (state === "out") {
		return <p className="font-semibold text-foreground">Out there now</p>;
	}
	if (state === "hidden") {
		return <p className="text-muted-foreground">Not found yet</p>;
	}
	const { foundAt, foundBy, foundMap } = card;
	return (
		<>
			<p className="text-muted-foreground">
				Found by
				{foundBy ? (
					<PlayerLink
						className="block truncate py-0.5 font-semibold text-foreground text-sm hover:underline"
						steamId={foundBy.steamId}
					>
						{foundBy.name || "A player"}
					</PlayerLink>
				) : (
					<span className="block font-semibold text-foreground text-sm">
						A player
					</span>
				)}
			</p>
			{foundMap ? (
				<Link
					className="hidden truncate py-0.5 text-muted-foreground hover:underline sm:block"
					href={mapHref(foundMap)}
				>
					{prettyMap(foundMap)}
				</Link>
			) : null}
			<p className="hidden text-muted-foreground sm:block">
				<time dateTime={foundAt ?? undefined} suppressHydrationWarning>
					{formatViewerDateTime(foundAt)}
				</time>
			</p>
		</>
	);
}

function Slot({
	card,
	children,
	state,
}: {
	card: number;
	children: ReactNode;
	state: CardState;
}) {
	return (
		<li
			className="hunt-slot min-w-0"
			data-state={state}
			style={
				{ "--i": card - 1, "--side": ((card - 1) % 3) - 1 } as CSSProperties
			}
		>
			{children}
		</li>
	);
}

/** The nine cards of a hunt; `held` are the ones this player has now. */
export function HuntCards({
	held,
	hunt,
}: {
	held: readonly number[];
	hunt: HuntView;
}) {
	return (
		<section aria-labelledby="hunt-cards" className="space-y-4">
			<div className="flex items-baseline justify-between gap-4">
				<h2
					className="font-display font-extrabold text-2xl uppercase leading-none"
					id="hunt-cards"
				>
					The cards
				</h2>
				<p className="font-semibold text-sm tabular-nums">
					{hunt.found} of {hunt.cards.length} found
				</p>
			</div>
			<ol className="hunt-cards">
				{hunt.cards.map((card) => {
					const state = cardState(card, hunt.now);
					return (
						<Slot card={card.card} key={card.card} state={state}>
							<CardFace
								card={card.card}
								image={card.image}
								name={card.name}
								state={state}
								yours={held.includes(card.card)}
							/>
							<div className="mt-2 text-center text-xs sm:mt-3">
								<Caption card={card} state={state} />
							</div>
						</Slot>
					);
				})}
			</ol>
		</section>
	);
}

/** The same nine face down, before the first hunt. */
export function HuntCardsToCome({ cards }: { cards: readonly HuntCard[] }) {
	return (
		<ol aria-label="The nine cards" className="hunt-cards">
			{cards.map(({ card, image, name }) => (
				<Slot card={card} key={card} state="hidden">
					<CardFace card={card} image={image} name={name} state="hidden" />
				</Slot>
			))}
		</ol>
	);
}
