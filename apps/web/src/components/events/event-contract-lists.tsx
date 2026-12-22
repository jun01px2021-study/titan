"use client";

// What the event form's contract dialogs list (#1148): the host's own open
// contracts, and the contracts of their past events to copy from. Plus the
// note and the failed-to-load box every one of those dialogs uses.
import type {
	PastEventContracts,
	PastEventContractsResult,
} from "@hype/contracts/events";
import type {
	PlayerContractMine,
	PlayerContractSummary,
} from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { dollars } from "@/components/player-contracts/format";
import { api } from "@/lib/api-client";
import { countLabel, formatDate } from "@/lib/format";

import { contractLine } from "./event-contracts-field";

export const MINE_KEY = ["player-contracts", "mine"];
const PAST_KEY = ["events", "mine", "contracts"];
const OPEN_STATUSES = new Set(["live", "pending"]);

export const Note = ({ children }: { children: ReactNode }) => (
	<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
		{children}
	</p>
);

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-3">
			<p className="text-muted-foreground text-sm">
				This did not load. Check your connection.
			</p>
			<Button onClick={onRetry} size="sm" type="button" variant="outline">
				Try again
			</Button>
		</div>
	);
}

function ContractRow({
	contract,
	line,
	onPick,
}: {
	contract: PlayerContractSummary;
	line: string;
	onPick: (contract: PlayerContractSummary) => void;
}) {
	return (
		<button
			className="w-full rounded-lg p-2 text-left outline-none hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
			onClick={() => onPick(contract)}
			type="button"
		>
			<span className="block truncate font-semibold text-sm">
				{contract.name}
			</span>
			<span className="mt-0.5 block text-muted-foreground text-xs">{line}</span>
		</button>
	);
}

/** The host's own open contracts that are not on the event yet. */
export function MyContracts({
	linked,
	onPick,
}: {
	linked: string[];
	onPick: (contract: PlayerContractSummary) => void;
}) {
	const mine = useQuery({
		queryFn: () => api.get<PlayerContractMine>("/api/player-contracts/mine"),
		queryKey: MINE_KEY,
	});
	if (mine.isPending) {
		return <Note>Loading your contracts</Note>;
	}
	if (!mine.data) {
		return <LoadFailed onRetry={() => mine.refetch()} />;
	}
	const open = mine.data.items.filter(
		(c) => OPEN_STATUSES.has(c.status) && !linked.includes(c.id)
	);
	if (open.length === 0) {
		return (
			<Note>
				You have no other open contracts. Create one for this event instead.
			</Note>
		);
	}
	return (
		<ul className="max-h-80 space-y-1 overflow-y-auto">
			{open.map((contract) => (
				<li key={contract.id}>
					<ContractRow
						contract={contract}
						line={contractLine(contract)}
						onPick={onPick}
					/>
				</li>
			))}
		</ul>
	);
}

/** "$20 per completion, 5 completions, 2 tasks": what a copy starts with. */
const copyLine = (contract: PlayerContractSummary) =>
	[
		`${dollars(contract.rewardCents)} per completion`,
		countLabel(contract.slots, "completion"),
		countLabel(contract.tasks.length, "task"),
	].join(", ");

function PastEvent({
	event,
	onPick,
}: {
	event: PastEventContracts;
	onPick: (contract: PlayerContractSummary) => void;
}) {
	return (
		<li>
			<div className="flex items-baseline gap-2 px-2 text-xs">
				<h3 className="min-w-0 truncate font-medium">{event.title}</h3>
				<time
					className="ml-auto shrink-0 text-muted-foreground"
					dateTime={event.startAt}
				>
					{formatDate(event.startAt)}
				</time>
			</div>
			<ul>
				{event.contracts.map((contract) => (
					<li key={contract.id}>
						<ContractRow
							contract={contract}
							line={copyLine(contract)}
							onPick={onPick}
						/>
					</li>
				))}
			</ul>
		</li>
	);
}

/** The player's past events that had contracts, each with those contracts. */
export function PastContracts({
	onPick,
}: {
	onPick: (contract: PlayerContractSummary) => void;
}) {
	const past = useQuery({
		queryFn: () =>
			api.get<PastEventContractsResult>("/api/events/mine/contracts"),
		queryKey: PAST_KEY,
	});
	if (past.isPending) {
		return <Note>Loading your past events</Note>;
	}
	if (!past.data) {
		return <LoadFailed onRetry={() => past.refetch()} />;
	}
	if (past.data.items.length === 0) {
		return (
			<Note>
				None of your past events had a contract. Create one for this event
				instead.
			</Note>
		);
	}
	return (
		<ul className="max-h-80 space-y-3 overflow-y-auto">
			{past.data.items.map((event) => (
				<PastEvent event={event} key={event.id} onPick={onPick} />
			))}
		</ul>
	);
}
