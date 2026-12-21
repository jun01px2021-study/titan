import { formatSpan } from "@hype/contracts/contract-time";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Skeleton } from "@hype/ui/components/skeleton";
import Link from "next/link";
import type { ReactNode } from "react";
import { OpenSection } from "@/components/core/open-section";
import { LocalTime } from "./hub-clock";
import type { ContractsTab } from "./hub-tabs";
import { KIND } from "./kind-meta";
import type { ContractsHub, HubView } from "./types";

/** A zone title in the display face with a short note beside it. */
export function ZoneHeading({
	id,
	title,
	note,
}: {
	id: string;
	title: string;
	note?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pb-3">
			<h2
				className="font-display font-extrabold text-xl uppercase leading-none"
				id={id}
			>
				{title}
			</h2>
			{note ? <p className="text-muted-foreground text-xs">{note}</p> : null}
		</div>
	);
}

/** The free daily slots as one dashed box, with the time of the next drop. */
export function QuestSlots({
	free,
	nextDropMs,
	nowMs,
}: {
	free: number;
	nextDropMs: number | null;
	nowMs: number;
}) {
	if (free <= 0) {
		return null;
	}
	return (
		<div className="rounded-2xl border border-border border-dashed px-4 py-5 text-center">
			<p className="font-display font-extrabold text-lg uppercase leading-none">
				{free === 1 ? "1 empty slot" : `${free} empty slots`}
			</p>
			<p className="mt-1.5 text-muted-foreground text-xs">
				{nextDropMs !== null && nextDropMs > nowMs
					? `The next daily contract drops in ${formatSpan(nextDropMs - nowMs)}, while you are on a Titan server.`
					: "A daily contract drops the next time you are on a Titan server."}
			</p>
		</div>
	);
}

/**
 * The last tile of the board: when the board restocks, and that a
 * restock is a roll per contract, not a promise. It fills the odd cell of the
 * grid, or runs across both columns under an even number of cards.
 */
export function RestockTile({
	restockMs,
	nowMs,
}: {
	restockMs: number;
	nowMs: number;
}) {
	return (
		<li className="flex flex-col justify-center rounded-2xl border border-border border-dashed px-4 py-5 text-center md:odd:col-span-2">
			<p className="font-display font-extrabold text-lg uppercase leading-none">
				Board restocks in {formatSpan(restockMs - nowMs)}
			</p>
			<p className="mx-auto mt-1.5 max-w-sm text-muted-foreground text-xs">
				The board restocks on <LocalTime date={restockMs} nowMs={nowMs} />. Each
				contract has its own chance to return, so a restock can bring nothing
				new.
			</p>
		</li>
	);
}

const same = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((value) => b.includes(value));

/** What would fill the list, when only the status (and one type) is picked. */
function hint(view: HubView, hub: ContractsHub): string {
	if (view.kind.length === 1 && view.kind[0] === "side") {
		return `Side contracts pop up while you play. Today: ${hub.side.today} of ${hub.side.perDay}.`;
	}
	if (same(view.status, ["ready"])) {
		return "A contract shows up here when every task is done. Daily contracts pay out on their own.";
	}
	if (
		same(view.status, ["claimed", "ended"]) ||
		same(view.status, ["claimed"])
	) {
		return "Claimed, dropped and timed-out contracts are listed here.";
	}
	if (same(view.track, ["tracked"])) {
		return "Pin a contract from its card and it shows up here.";
	}
	return "Try fewer filters, or another status.";
}

/** A view that matches nothing: say so, what would fill it, and a way back. */
export function FilterEmpty({
	view,
	hub,
	onReset,
}: {
	view: HubView;
	hub: ContractsHub;
	onReset: () => void;
}) {
	const kind = view.kind.length === 1 && view.kind[0] ? view.kind[0] : null;
	let title = "Nothing matches these filters";
	if (view.q.trim() !== "") {
		title = `Nothing matches "${view.q.trim()}"`;
	} else if (kind) {
		title = `No ${KIND[kind].plural.toLowerCase()} match these filters`;
	}
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>{title}</EmptyTitle>
				<EmptyDescription>{hint(view, hub)}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<button
					className={buttonVariants({ size: "sm", variant: "outline" })}
					onClick={onReset}
					type="button"
				>
					Clear filters
				</button>
			</EmptyContent>
		</Empty>
	);
}

/** What a player who holds nothing on a tab yet is told comes next. */
function emptyWords(tab: ContractsTab, hub: ContractsHub, nowMs: number) {
	if (tab === "bounties") {
		const restock = new Date(hub.jobs.nextRestockAt).getTime();
		return `The board restocks in ${formatSpan(restock - nowMs)}. Side contracts pop up during a round on a Titan server. Everything you take is tracked here on its own.`;
	}
	if (tab === "campaign") {
		return "No campaign is running for you right now. New ones open with events and updates, and count on their own while you play.";
	}
	return "Your first daily contract drops once you play on a Titan server. Everything you get is tracked here on its own.";
}

/** A player who holds nothing on the tab yet: what comes, and where to play. */
export function HubEmpty({
	hub,
	nowMs,
	tab = "daily",
}: {
	hub: ContractsHub;
	nowMs: number;
	tab?: ContractsTab;
}) {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>Nothing to track yet</EmptyTitle>
				<EmptyDescription>{emptyWords(tab, hub, nowMs)}</EmptyDescription>
			</EmptyHeader>
			<OpenSection href="/servers">
				<EmptyContent>
					<Link className={buttonVariants({ size: "sm" })} href="/servers">
						Find a server
					</Link>
				</EmptyContent>
			</OpenSection>
		</Empty>
	);
}

const CARD_KEYS = ["a", "b", "c", "d"];

/** The page while the first answer loads: the same blocks, greyed. */
export function HubSkeleton() {
	return (
		<div aria-busy="true" className="space-y-5">
			<span className="sr-only">Loading your contracts</span>
			<Skeleton className="h-24 w-full rounded-2xl" />
			<Skeleton className="h-8 w-72 max-w-full rounded-full" />
			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{CARD_KEYS.map((key) => (
					<Skeleton className="h-72 w-full rounded-2xl" key={key} />
				))}
			</div>
		</div>
	);
}
