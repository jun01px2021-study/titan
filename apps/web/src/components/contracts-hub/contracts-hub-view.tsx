"use client";

import { applyHubView } from "@hype/contracts/contracts-hub-filter";
import {
	DEFAULT_VIEW,
	isDefaultView,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";
import { type ReactNode, useMemo } from "react";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";

import { ContractCard } from "./contract-card";
import { ContractsHeader } from "./contracts-header";
import { FestiveProgress } from "./festive-progress";
import { useHubClock } from "./hub-clock";
import { HubFilters } from "./hub-filters";
import { ms, openCount, sortContracts } from "./hub-model";
import {
	FilterEmpty,
	HubEmpty,
	HubSkeleton,
	QuestSlots,
	RestockTile,
	ZoneHeading,
} from "./hub-states";
import { HubSummary } from "./hub-summary";
import { type ContractsTab, scopeHub, TAB_HREF } from "./hub-tabs";
import { heldContract } from "./take-words";
import type {
	ContractsHub,
	HubActions,
	HubContract,
	HubView,
	HubViewResult,
} from "./types";

interface BoardProps {
	actions: HubActions;
	hub: ContractsHub;
	nowMs: number;
	onViewChange: (next: HubView) => void;
	tab: ContractsTab;
	view: HubView;
}

/**
 * The filtered, sorted list and chip counts for a view. The server's answer
 * is used while it is for this view and knows every card; after a pick (and
 * on a tab, which holds only some kinds) it is worked out here with the same
 * shared code, so chips never wait.
 */
export function viewResult(
	hub: ContractsHub,
	view: HubView,
	nowMs: number
): Omit<HubViewResult, "filter"> {
	const known = new Set(hub.contracts.map((c) => c.id));
	if (
		hub.view &&
		viewToQuery(hub.view.filter) === viewToQuery(view) &&
		hub.view.total === hub.contracts.length &&
		hub.view.ids.every((id) => known.has(id))
	) {
		return hub.view;
	}
	return applyHubView(hub.contracts, view, nowMs);
}

function inOrder(hub: ContractsHub, ids: readonly string[]): HubContract[] {
	const byId = new Map(hub.contracts.map((c) => [c.id, c]));
	return ids.flatMap((id) => {
		const c = byId.get(id);
		return c ? [c] : [];
	});
}

function Cards({
	list,
	hub,
	nowMs,
	actions,
	tail,
}: Pick<BoardProps, "actions" | "hub" | "nowMs"> & {
	list: HubContract[];
	/** A last tile after the cards (the next restock). */
	tail?: ReactNode;
}) {
	const holding = heldContract(hub.contracts);
	return (
		<ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
			{list.map((contract) => (
				<li className="flex [&>article]:w-full" key={contract.id}>
					<ContractCard
						actions={actions}
						contract={contract}
						holding={holding}
						nowMs={nowMs}
						viewer={hub.viewer}
					/>
				</li>
			))}
			{tail}
		</ul>
	);
}

/** The heading over a tab's cards while no filter is on. */
function boardHeading(tab: ContractsTab, hub: ContractsHub, nowMs: number) {
	if (tab === "daily") {
		const held = openCount(hub.contracts, "quest", nowMs);
		return {
			note: `No time limit. ${held} of ${hub.quests.max} slots`,
			title: "Your daily contracts",
		};
	}
	if (tab === "bounties") {
		return {
			note: `Side contracts today: ${hub.side.today} of ${hub.side.perDay}`,
			title: "Bounty board",
		};
	}
	return null;
}

/**
 * The tab's cards. With no filter on, Daily ends with its free slots and
 * Bounties with the next restock; a filter that matches nothing says so.
 */
function Board(props: BoardProps & { visible: HubContract[] }) {
	const { hub, nowMs, view, actions, onViewChange, tab, visible } = props;
	if (hub.contracts.length === 0) {
		return <HubEmpty hub={hub} nowMs={nowMs} tab={tab} />;
	}
	const plain = isDefaultView(view);
	const slots =
		tab === "daily" && plain
			? Math.max(0, hub.quests.max - openCount(hub.contracts, "quest", nowMs))
			: 0;
	if (visible.length === 0 && slots === 0) {
		return (
			<FilterEmpty
				hub={hub}
				onReset={() => onViewChange({ ...DEFAULT_VIEW, sort: view.sort })}
				view={view}
			/>
		);
	}
	const heading = plain ? boardHeading(tab, hub, nowMs) : null;
	return (
		<section aria-labelledby={heading ? "zone-board" : undefined}>
			{heading ? (
				<ZoneHeading
					id="zone-board"
					note={heading.note}
					title={heading.title}
				/>
			) : null}
			<div className="space-y-4">
				<Cards
					actions={actions}
					hub={hub}
					list={visible}
					nowMs={nowMs}
					tail={
						tab === "bounties" && plain ? (
							<RestockTile
								nowMs={nowMs}
								restockMs={ms(hub.jobs.nextRestockAt) ?? nowMs}
							/>
						) : undefined
					}
				/>
				<QuestSlots
					free={slots}
					nextDropMs={ms(hub.quests.nextDropAt)}
					nowMs={nowMs}
				/>
			</div>
		</section>
	);
}

/** What a visitor is asked to sign in for, per tab. */
const SIGN_IN: Record<ContractsTab, { description: string; title: string }> = {
	bounties: {
		description:
			"Take a contract from the board, finish its tasks on a Titan server before the time runs out, and claim the pay here.",
		title: "Sign in to take bounties",
	},
	campaign: {
		description:
			"Campaigns count on their own while you play. Sign in to see your progress and claim rewards here.",
		title: "Sign in to follow campaigns",
	},
	daily: {
		description:
			"Daily contracts drop while you play on a Titan server and are tracked on their own. Sign in to see yours and claim rewards here.",
		title: "Sign in to get daily contracts",
	},
};

/** A visitor: why to sign in, and the board as it stands today. */
function Visitor({
	actions,
	hub,
	nowMs,
	tab,
}: Pick<BoardProps, "actions" | "hub" | "nowMs" | "tab">) {
	return (
		<div className="space-y-8">
			<SignInRequired callbackURL={TAB_HREF[tab]} {...SIGN_IN[tab]} />
			{hub.contracts.length > 0 ? (
				<section aria-labelledby="zone-board">
					<ZoneHeading
						id="zone-board"
						note="Take one here once you sign in, or on a Titan server"
						title="On the board today"
					/>
					<Cards
						actions={actions}
						hub={hub}
						list={sortContracts(hub.contracts, nowMs)}
						nowMs={nowMs}
					/>
				</section>
			) : null}
		</div>
	);
}

/**
 * One tab of the Contracts page on the hub's data: Daily, Bounties, or
 * Campaign while the campaign sets are off. It only draws what it is given;
 * a container fetches the hub, keeps the view (in the URL and per user) and
 * wires the actions.
 */
export function ContractsHubView({
	banner,
	hub: fullHub,
	tab,
	view,
	onViewChange,
	actions,
	loading = false,
}: {
	/** A strip under the header (side objectives running on Bounties). */
	banner?: ReactNode;
	/** The whole hub: the tab picks its own kinds out of it. */
	hub: ContractsHub;
	tab: ContractsTab;
	view: HubView;
	onViewChange: (next: HubView) => void;
	actions: HubActions;
	loading?: boolean;
}) {
	const hub = useMemo(() => scopeHub(fullHub, tab), [fullHub, tab]);
	const nowMs = useHubClock(ms(hub.now) ?? 0);
	let body: ReactNode;
	if (loading) {
		body = <HubSkeleton />;
	} else if (hub.viewer) {
		const result = viewResult(hub, view, nowMs);
		const visible = inOrder(hub, result.ids);
		body = (
			<div className="flex flex-col gap-5">
				<HubSummary actions={actions} hub={hub} nowMs={nowMs} tab={tab} />
				<FestiveProgress contracts={hub.contracts} nowMs={nowMs} />
				{hub.contracts.length > 0 ? (
					<HubFilters
						facets={result.facets}
						hub={hub}
						onChange={onViewChange}
						shown={visible.length}
						view={view}
					/>
				) : null}
				<Board
					actions={actions}
					hub={hub}
					nowMs={nowMs}
					onViewChange={onViewChange}
					tab={tab}
					view={view}
					visible={visible}
				/>
			</div>
		);
	} else {
		body = <Visitor actions={actions} hub={hub} nowMs={nowMs} tab={tab} />;
	}

	return (
		<PageContainer>
			<ContractsHeader tab={tab} />
			{banner}
			{body}
		</PageContainer>
	);
}
