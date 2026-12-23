"use client";

import { formatSpan } from "@hype/contracts/contract-time";
import {
	activeFilterCount,
	DEFAULT_VIEW,
} from "@hype/contracts/contracts-hub-view";
import { Button, buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";

import { OpenSection } from "@/components/core/open-section";
import { newFirst } from "@/hooks/use-news";

import { ActiveContract } from "./active-contract";
import { BoardBanner } from "./board-banner";
import { BoardTabs } from "./board-tabs";
import { ContractCards } from "./contract-cards";
import { EventMessage } from "./event-message";
import { boardParts, eventProgress, limitWords } from "./hub-board";
import { LocalTime } from "./hub-clock";
import { HubFilters } from "./hub-filters";
import { ms } from "./hub-model";
import { FilterEmpty } from "./hub-states";
import { type BoardTab, scopeHub } from "./hub-tabs";
import { heldContract } from "./take-words";
import type { ContractsHub, HubActions, HubContract, HubView } from "./types";

/** Three cards in a row; Elite contracts are bigger, two in a row. */
const COLUMNS: Record<BoardTab, string> = {
	elite: "md:grid-cols-2",
	market: "md:grid-cols-2 lg:grid-cols-3",
	side: "md:grid-cols-2 lg:grid-cols-3",
};
/** Finished contracts shown before "Show all". */
const DONE_SHOWN = 6;

/** When the Market gets new contracts, with the day in the player's time. */
function Restock({ hub, nowMs }: { hub: ContractsHub; nowMs: number }) {
	const at = ms(hub.jobs.nextRestockAt) ?? nowMs;
	return (
		<div className="rounded-2xl border-2 px-4 py-5 text-center">
			<p className="text-muted-foreground text-sm">Market restocks in</p>
			<p className="mt-1 font-display font-extrabold text-3xl uppercase tabular-nums leading-none">
				{formatSpan(at - nowMs)}
			</p>
			<p className="mt-2 text-muted-foreground text-sm">
				<LocalTime date={at} nowMs={nowMs} />, your time
			</p>
		</div>
	);
}

/** A tab with nothing to take: what comes next, and when. */
function NothingLeft({
	hub,
	nowMs,
	tab,
}: {
	hub: ContractsHub;
	nowMs: number;
	tab: BoardTab;
}) {
	let title = "No contracts left. Come back again!";
	let note: ReactNode;
	if (tab === "market") {
		const at = ms(hub.jobs.nextRestockAt) ?? nowMs;
		note = `Market restocks in ${formatSpan(at - nowMs)}`;
	} else if (tab === "side") {
		title = "No side contracts right now.";
		note = "They pop up during a round on a Titan server.";
	} else {
		title = "No Elite contracts right now.";
		note = "When there is one, it shows up here with what you need to take it.";
	}
	return (
		<div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
			<p className="text-balance font-display font-extrabold text-2xl uppercase leading-tight">
				{title}
			</p>
			<p className="text-muted-foreground tabular-nums">{note}</p>
			{tab === "side" ? (
				<OpenSection href="/servers">
					<Link className={buttonVariants({ size: "sm" })} href="/servers">
						Find a server
					</Link>
				</OpenSection>
			) : null}
		</div>
	);
}

/** Everything done on this tab, dimmed, each with when it was claimed. */
function Completed({
	children,
	count,
	onAll,
}: {
	children: ReactNode;
	count: number;
	/** Shows the rest; undefined when all of them are on the page. */
	onAll?: () => void;
}) {
	return (
		<section aria-labelledby="completed-contracts" className="space-y-4">
			<h2
				className="rounded-2xl bg-tint px-4 py-3 text-center font-display font-extrabold text-xl uppercase leading-none"
				id="completed-contracts"
			>
				Completed
			</h2>
			<div className="opacity-75 transition-opacity focus-within:opacity-100 hover:opacity-100 motion-reduce:transition-none">
				{children}
			</div>
			{onAll ? (
				<div className="text-center">
					<Button onClick={onAll} size="sm" variant="outline">
						Show all {count}
					</Button>
				</div>
			) : null}
		</section>
	);
}

/**
 * The board page (#1667): the event message, the contract the player holds,
 * the three big tabs, and under them the open tab: its banner with the
 * Handler, what there is to take, what is finished and, on the Market, when
 * new ones come. A visitor is asked to sign in where the held contract would
 * be, and sees the same contracts.
 */
export function BoardView({
	actions,
	hub: fullHub,
	newIds,
	nowMs,
	onViewChange,
	signIn,
	still = false,
	tab,
	view,
}: {
	actions: HubActions;
	/** The whole hub: the contract the player holds may be another tab's. */
	hub: ContractsHub;
	newIds?: ReadonlySet<string>;
	nowMs: number;
	onViewChange: (next: HubView) => void;
	/** Asks a visitor to sign in. */
	signIn: ReactNode;
	/** The loading page: no Handler to load for it. */
	still?: boolean;
	tab: BoardTab;
	view: HubView;
}) {
	const [allDone, setAllDone] = useState(false);
	const hub = useMemo(() => scopeHub(fullHub, tab), [fullHub, tab]);
	const parts = boardParts(hub, view, nowMs);
	const { completed, facets, stock } = parts;
	const available = newFirst(
		parts.available,
		(contract) => newIds?.has(contract.id) ?? false
	);
	const holding = heldContract(fullHub.contracts);
	const event = eventProgress(fullHub.contracts, nowMs);
	const filtered = activeFilterCount(view) > 0;
	const cards = (list: HubContract[], label: string, done = false) => (
		<ContractCards
			actions={actions}
			className={done ? COLUMNS.market : COLUMNS[tab]}
			holding={holding}
			label={label}
			layout={done && view.layout === "stack" ? "grid" : view.layout}
			list={list}
			newIds={newIds}
			nowMs={nowMs}
			viewer={hub.viewer}
		/>
	);
	let offers: ReactNode;
	if (available.length > 0) {
		offers = cards(available, "Contracts to take");
	} else if (filtered && stock.length > 0) {
		offers = (
			<FilterEmpty
				onReset={() =>
					onViewChange({
						...DEFAULT_VIEW,
						layout: view.layout,
						sort: view.sort,
					})
				}
				view={view}
			/>
		);
	} else {
		offers = <NothingLeft hub={hub} nowMs={nowMs} tab={tab} />;
	}
	return (
		<div className="space-y-6 sm:space-y-8">
			{event ? <EventMessage event={event} /> : null}
			{hub.viewer ? (
				<ActiveContract actions={actions} hub={fullHub} nowMs={nowMs} />
			) : (
				signIn
			)}
			<div className="space-y-4">
				<BoardTabs tab={tab} />
				<BoardBanner
					hub={hub}
					limit={limitWords(stock)}
					still={still}
					tab={tab}
				/>
				{stock.length + completed.length > 0 || filtered ? (
					<HubFilters
						board
						facets={facets}
						hub={hub}
						onChange={onViewChange}
						shown={available.length + completed.length}
						view={view}
					/>
				) : null}
				{offers}
			</div>
			{completed.length > 0 ? (
				<Completed
					count={completed.length}
					onAll={
						allDone || completed.length <= DONE_SHOWN
							? undefined
							: () => setAllDone(true)
					}
				>
					{cards(
						allDone ? completed : completed.slice(0, DONE_SHOWN),
						"Completed contracts",
						true
					)}
				</Completed>
			) : null}
			{tab === "market" && stock.length > 0 ? (
				<Restock hub={hub} nowMs={nowMs} />
			) : null}
		</div>
	);
}
