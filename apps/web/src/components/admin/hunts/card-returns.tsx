"use client";

import {
	type HuntCardPlace,
	huntCardName,
	type StaffHuntCards,
} from "@hype/contracts/hunt";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { QueryState } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { formatViewerDateTime } from "@/lib/utc";

import { Section, TableSkeleton } from "../shared";
import { HUNTS_KEY, HUNTS_PATH } from "./hunts-api";

const PLACES: Record<HuntCardPlace, string> = {
	auction: "In an auction",
	bundle: "In a bundle",
	collection: "In a collection book",
	elsewhere: "In a game or a parcel",
	inventory: "In the inventory",
	listing: "For sale",
	wrapped: "Wrapped as a present",
};

function CardRow({ row }: { row: StaffHuntCards["cards"][number] }) {
	const { card, due, holder, idleSince, leavesAt, place, warnedAt, why } = row;
	return (
		<li className="space-y-1 rounded-2xl bg-card p-4 text-xs">
			<div className="flex flex-wrap items-center gap-2">
				<h3 className="font-medium text-sm">{huntCardName(card)}</h3>
				{due ? <StatusPill tone="bad">Goes back now</StatusPill> : null}
			</div>
			<p className="text-sm">
				{holder ? (
					<Link
						className="font-medium hover:underline"
						href={`/u/${holder.steamId}`}
					>
						{holder.name || holder.steamId}
					</Link>
				) : (
					"No holder found"
				)}
				{place ? `. ${PLACES[place]}.` : null}
			</p>
			<div className="text-muted-foreground">
				<p>{why}</p>
				{idleSince ? (
					<p>Days without play count from {formatViewerDateTime(idleSince)}</p>
				) : null}
				{warnedAt ? <p>Notice sent {formatViewerDateTime(warnedAt)}</p> : null}
				{leavesAt ? <p>Goes back {formatViewerDateTime(leavesAt)}</p> : null}
			</div>
		</li>
	);
}

/**
 * Every found card of the running hunt and when it would go back into play
 * (#2027). Only a look: it is right while the switch is off too.
 */
export function CardReturns({ on }: { on: boolean }) {
	const query = useQuery({
		queryFn: () => api.get<StaffHuntCards>(`${HUNTS_PATH}/cards`),
		queryKey: [...HUNTS_KEY, "cards"],
	});
	const cards = query.data?.cards ?? [];
	return (
		<Section
			description={
				on
					? "The found cards of the running hunt, and when each goes back."
					: "What would happen if you turned it on now. Nothing goes back while it is off."
			}
			title="Cards that go back into play"
		>
			<QueryState
				empty={
					<p className="text-muted-foreground text-sm">
						No card of a running hunt is with a player.
					</p>
				}
				error={query.data ? null : query.error}
				errorTitle="Couldn't load the cards"
				isEmpty={cards.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<TableSkeleton rows={3} />}
			>
				<ul className="grid gap-2 sm:grid-cols-2">
					{cards.map((row) => (
						<CardRow key={row.card} row={row} />
					))}
				</ul>
			</QueryState>
		</Section>
	);
}
