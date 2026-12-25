"use client";

import type { HuntAnswer, HuntCard, HuntView } from "@hype/contracts/hunt";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useEffect } from "react";

import { QueryState } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { announce } from "@/lib/a11y";

import { HuntCards, HuntCardsToCome } from "./hunt-cards";
import { HuntEnds, HuntNowPanel, NextHunt } from "./hunt-now";
import {
	HuntClaim,
	HuntHand,
	HuntLeaves,
	HuntPrize,
	HuntWon,
} from "./hunt-prize";
import { huntRules } from "./hunt-words";
import { useHunt, useHuntClaim, useHuntMine } from "./use-hunt";

type Next = HuntAnswer["next"];

const NO_CARDS: readonly number[] = [];

function Rules({ returnDays }: { returnDays: number | null }) {
	return (
		<section aria-labelledby="hunt-rules" className="space-y-4">
			<h2
				className="font-display font-extrabold text-2xl uppercase leading-none"
				id="hunt-rules"
			>
				How it works
			</h2>
			<ol className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
				{huntRules(returnDays).map((rule, index) => (
					<li className="flex gap-3 text-sm" key={rule}>
						<span
							aria-hidden="true"
							className="font-display font-extrabold text-2xl text-muted-foreground leading-none"
						>
							{index + 1}
						</span>
						<span className="text-pretty">{rule}</span>
					</li>
				))}
			</ol>
		</section>
	);
}

/** No hunt has run yet: what it will be, and nothing made up. */
function NoHunt({
	cards,
	next,
	returnDays,
}: {
	cards: readonly HuntCard[];
	next: Next;
	returnDays: number | null;
}) {
	return (
		<div className="space-y-10">
			{next ? (
				<NextHunt next={next} />
			) : (
				<section className="hunt-panel space-y-3 p-6 sm:p-8">
					<h2 className="text-balance font-display font-extrabold text-3xl uppercase leading-none">
						No hunt yet
					</h2>
					<p className="max-w-prose text-pretty text-white/90">
						Nobody has started a hunt so far. When one starts, the cards and
						their clues show up here.
					</p>
				</section>
			)}
			<div className="mx-auto max-w-3xl">
				<HuntCardsToCome cards={cards} />
			</div>
			<Rules returnDays={returnDays} />
		</div>
	);
}

function Hunt({
	hunt,
	next,
	returnDays,
}: {
	hunt: HuntView;
	next: Next;
	returnDays: number | null;
}) {
	const { data: me } = useMe();
	const running = hunt.state === "running";
	const mine = useHuntMine(hunt.number, running && Boolean(me));
	const claim = useHuntClaim(hunt.number);
	const hand = mine.data?.hunt === hunt.number ? mine.data : undefined;
	const held = hand?.held ?? NO_CARDS;
	// The public answer is a few seconds behind the claim.
	const claimed = claim.data;
	const full = held.length === hunt.cards.length;
	const won = !running || claimed !== undefined;
	const iWon =
		claimed !== undefined ||
		(hunt.winner !== null && hunt.winner.steamId === me?.user.steamId);
	useEffect(() => {
		if (claimed) {
			announce("You won the hunt.");
		}
	}, [claimed]);
	return (
		<div className="space-y-10">
			<div className="space-y-1">
				<p className="break-words font-display font-extrabold text-3xl leading-tight">
					{hunt.name}
				</p>
				{hunt.endsAt && !won ? <HuntEnds at={hunt.endsAt} /> : null}
			</div>
			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:gap-x-10">
				<div className="space-y-4 lg:col-start-2 lg:row-start-1">
					{won ? <HuntWon claimed={claimed} hunt={hunt} mine={iWon} /> : null}
					{!won && full ? (
						<HuntClaim busy={claim.isPending} onClaim={() => claim.mutate()} />
					) : null}
					{won || full ? null : <HuntNowPanel hunt={hunt} />}
					{won && next ? <NextHunt next={next} /> : null}
				</div>
				<div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
					<HuntCards held={held} hunt={hunt} />
				</div>
				<div className="lg:col-start-2 lg:row-start-2">
					<HuntPrize prize={hunt}>
						{won ? null : (
							<HuntHand
								failed={mine.isError && mine.data === undefined}
								held={held.length}
								loading={Boolean(me) && mine.isPending}
								onRetry={() => mine.refetch()}
								signedIn={Boolean(me)}
								total={hunt.cards.length}
							/>
						)}
						{won || !hand ? null : (
							<HuntLeaves hunt={hunt} leaves={hand.leaves} />
						)}
					</HuntPrize>
				</div>
			</div>
			<Rules returnDays={returnDays} />
		</div>
	);
}

function HuntSkeleton() {
	return (
		<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
			<Skeleton className="h-48 rounded-2xl lg:order-last" />
			<Skeleton className="h-[36rem] rounded-2xl" />
		</div>
	);
}

/**
 * The Hunt (#387): the nine cards, who found which, the clues to the next one
 * and the prize. `cards` are the nine as they look, for before the first hunt.
 */
export function HuntPage({
	cards,
	initial,
}: {
	cards: readonly HuntCard[];
	/** The answer the server read; null when that failed. */
	initial: HuntAnswer | null;
}) {
	const query = useHunt(initial);
	// A failed refresh keeps what the server already read.
	const answer = query.data ?? initial;
	const hunt = answer?.hunt ?? null;
	const next = answer?.next ?? null;
	const returnDays = answer?.returnDays ?? null;
	return (
		<QueryState
			empty={<NoHunt cards={cards} next={next} returnDays={returnDays} />}
			error={answer ? null : query.error}
			errorTitle="Couldn't load the hunt"
			isEmpty={hunt === null}
			loading={query.isPending}
			onRetry={query.refetch}
			skeleton={<HuntSkeleton />}
		>
			{hunt ? (
				<Hunt
					hunt={hunt}
					key={hunt.number}
					next={next}
					returnDays={returnDays}
				/>
			) : null}
		</QueryState>
	);
}
