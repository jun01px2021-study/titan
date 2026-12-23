"use client";

import type {
	GuildContractPool,
	GuildContractWeek,
} from "@hype/contracts/guild-contracts";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Spinner } from "@hype/ui/components/spinner";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { ResetClock } from "@/components/core/reset-clock";
import { useGuildAction } from "@/components/guilds/use-guild-action";
import { api, errorMessage } from "@/lib/api-client";

/*
 * Only members see the week's contracts and only officers pick, so both are
 * chunks of their own (the cards still render on the server). The Guild tab's
 * loading page draws its sample with the same lazy cards.
 */
export const PickedContracts = dynamic(() =>
	import("./picked-contracts").then((m) => m.PickedContracts)
);
const PickContractList = dynamic(() =>
	import("./pick-contract-list").then((m) => m.PickContractList)
);

const base = (tag: string) =>
	`/api/guilds/${encodeURIComponent(tag)}/contracts`;

/** The pool while it loads, when it failed, or as the list to pick from. */
function PoolBody({
	busyId,
	onPick,
	pool,
}: {
	busyId: string | null;
	onPick: (contractId: string) => void;
	pool: UseQueryResult<GuildContractPool>;
}) {
	if (pool.isPending) {
		return (
			<div className="flex justify-center py-6">
				<Spinner />
			</div>
		);
	}
	if (pool.isError) {
		return (
			<p className="text-destructive text-sm">
				{errorMessage(pool.error, "Could not load the contracts.")}
			</p>
		);
	}
	return (
		<PickContractList busyId={busyId} items={pool.data.items} onPick={onPick} />
	);
}

/** Officers and the owner: the pool in a dialog (a 50dvh drawer on phones). */
function PickContractDialog({
	onOpenChange,
	open,
	picksLeft,
	tag,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	picksLeft: number;
	tag: string;
}) {
	const pool = useQuery({
		enabled: open,
		queryFn: () => api.get<GuildContractPool>(`${base(tag)}/pool`),
		queryKey: ["guilds", tag, "contracts", "pool"],
	});
	const pick = useGuildAction(
		(contractId: string) => api.post(base(tag), { contractId }),
		{ onDone: () => onOpenChange(false), success: "Contract picked." }
	);
	const left = pool.data?.picksLeft ?? picksLeft;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Pick a guild contract</DialogTitle>
					<DialogDescription>
						{left} {left === 1 ? "pick" : "picks"} left this week. Picks stay
						until the week ends on <ResetClock weekday={1} />.
					</DialogDescription>
				</DialogHeader>
				<PoolBody
					busyId={pick.isPending ? (pick.variables ?? null) : null}
					onPick={(id) => pick.mutate(id)}
					pool={pool}
				/>
			</DialogContent>
		</Dialog>
	);
}

/** The HQ's guild contracts with the pick and pin calls wired. */
export function GuildContractsLive({
	actionOf,
	members,
	nowMs,
	tag,
	week,
}: {
	actionOf?: (contractId: string) => ReactNode;
	members: number;
	nowMs: number;
	tag: string;
	week: GuildContractWeek;
}) {
	const [pickOpen, setPickOpen] = useState(false);
	const pin = useGuildAction(
		({ contractId, pinned }: { contractId: string; pinned: boolean }) =>
			api.put(`${base(tag)}/${encodeURIComponent(contractId)}/pin`, {
				pinned,
			}),
		{
			success: ({ pinned }) =>
				pinned ? "Contract pinned." : "Contract unpinned.",
		}
	);
	return (
		<>
			<PickedContracts
				actionOf={actionOf}
				busy={pin.isPending}
				members={members}
				nowMs={nowMs}
				onPick={() => setPickOpen(true)}
				onPin={(contractId, pinned) => pin.mutate({ contractId, pinned })}
				week={week}
			/>
			{week.canManage ? (
				<PickContractDialog
					onOpenChange={setPickOpen}
					open={pickOpen}
					picksLeft={week.picksMax - week.contracts.length}
					tag={tag}
				/>
			) : null}
		</>
	);
}
