"use client";

import type {
	BalanceListId,
	BalanceVersion,
} from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { HistoryIcon, Undo2Icon } from "lucide-react";
import type { ReactNode } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel } from "@/components/admin/kit/surface";
import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { ConfirmButton } from "@/components/core/confirm-button";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import {
	balanceListQuery,
	balanceVersionsQuery,
	useRollBack,
} from "./balance-queries";

const placeOf = (version: number) =>
	version === 0 ? "the config file" : `version ${version}`;

function sourceText({ restored, source }: BalanceVersion): string {
	if (source === "rollback") {
		return `Rolled back to ${placeOf(restored ?? 0)}`;
	}
	return source === "vote" ? "Voted by players" : "Changed by staff";
}

/** One press and a yes: the list goes back to this version, as a new one. */
function RollBackButton({
	base,
	list,
	to,
}: {
	base: number;
	list: BalanceListId;
	to: number;
}) {
	const rollBack = useRollBack(list);
	return (
		<ConfirmButton
			busy={rollBack.isPending}
			confirmLabel="Roll back"
			description="It is saved as a new version. Servers load it at their next map change."
			onConfirm={() => rollBack.mutate({ base, to })}
			size="default"
			title={`Roll back to ${placeOf(to)}?`}
		>
			<Undo2Icon data-icon="inline-start" />
			Roll back to this
		</ConfirmButton>
	);
}

function Version({
	action,
	version,
}: {
	action: ReactNode;
	version: BalanceVersion;
}) {
	return (
		<li>
			<Panel className="space-y-3">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0">
						<h2 className="flex flex-wrap items-center gap-2 font-semibold">
							Version {version.number}
							{version.live ? (
								<StatusPill dot tone="good">
									Live
								</StatusPill>
							) : null}
						</h2>
						<p className="text-muted-foreground text-sm">
							{sourceText(version)}
							{version.by ? ` · ${version.by.name}` : ""} ·{" "}
							<StaffTime date={version.createdAt} />
						</p>
						{version.note ? (
							<p className="mt-1 break-words text-sm">{version.note}</p>
						) : null}
					</div>
					{action}
				</div>
				<ul className="grid items-start gap-3 md:grid-cols-2">
					{version.diffs.map((diff) => (
						<li className="min-w-0 rounded-lg bg-tint p-3" key={diff.id}>
							<h3 className="mb-1 flex items-center gap-2 font-medium text-sm">
								<WeaponTile className="size-9" id={diff.id} />
								<span className="min-w-0 break-words">{diff.name}</span>
							</h3>
							<AttributeChanges after={diff.after} before={diff.before} />
						</li>
					))}
				</ul>
			</Panel>
		</li>
	);
}

/** Every saved version of a list, newest first, down to the config file. */
export function BalanceHistory({
	canEdit,
	list,
}: {
	canEdit: boolean;
	list: BalanceListId;
}) {
	const live = useQuery(balanceListQuery(list));
	const versions = useInfiniteQuery(balanceVersionsQuery(list));
	const error = live.error ?? versions.error;
	if (!(live.data && versions.data)) {
		return error ? (
			<LoadError
				error={error}
				onRetry={() => {
					live.refetch();
					versions.refetch();
				}}
				title="Could not load the versions"
			/>
		) : (
			<SkeletonRows className="h-40 rounded-xl" count={3} />
		);
	}
	const base = live.data.version;
	if (base === 0) {
		return (
			<EmptyState
				hint="Servers play with the config file. The first saved change is version 1."
				icon={HistoryIcon}
				title="No changes yet"
			/>
		);
	}
	const undo = (to: number) =>
		canEdit ? <RollBackButton base={base} list={list} to={to} /> : null;
	return (
		<>
			<ul className="space-y-3">
				{versions.data.pages
					.flatMap((page) => page.items)
					.map((version) => (
						<Version
							action={version.live ? null : undo(version.number)}
							key={version.number}
							version={version}
						/>
					))}
				{versions.hasNextPage ? null : (
					<li>
						<Panel className="flex flex-wrap items-center justify-between gap-3">
							<div>
								<h2 className="font-semibold">Config file</h2>
								<p className="text-muted-foreground text-sm">
									The list before anybody changed it.
								</p>
							</div>
							{undo(0)}
						</Panel>
					</li>
				)}
			</ul>
			{versions.hasNextPage ? (
				<Button
					busy={versions.isFetchingNextPage}
					onClick={() => versions.fetchNextPage()}
					variant="outline"
				>
					Older versions
				</Button>
			) : null}
		</>
	);
}
