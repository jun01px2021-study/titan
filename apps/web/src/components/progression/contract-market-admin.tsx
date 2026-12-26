"use client";

import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useState } from "react";
import { StackCell, StackTable } from "@/components/admin/kit/stack-table";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { api } from "@/lib/api-client";

import {
	type AdminOverview,
	BASE,
	EnabledSwitch,
	useAdminMutation,
} from "./admin-shared";
import { ContractMetaDialog, ContractsConfigCard } from "./contract-game-admin";
import { ContractRanksAdmin } from "./contract-ranks-admin";
import { ContractTasksDialog } from "./contract-tasks";
import { Section, SectionEmpty } from "./section";

const nameOf = (c: AdminOverview["contracts"][number]) =>
	c.name || `#${c.legacyId ?? c.id.slice(-6)}`;

/**
 * The contracts players are offered: their tasks, game settings (time limit,
 * entry fee), limits, ranks and restocking.
 */
export function ContractMarketAdmin({ data }: { data: AdminOverview }) {
	const [editing, setEditing] = useState<{
		acceptSound: string | null;
		id: string;
		name: string;
	} | null>(null);
	const [playing, setPlaying] = useState<{ id: string; name: string } | null>(
		null
	);
	const toggleContract = useAdminMutation(
		({ id, enabled }: { id: string; enabled: boolean }) =>
			api.patch(`${BASE}/contracts/${id}`, { enabled }),
		"Contract updated"
	);
	const restock = useAdminMutation(
		(v: { onlyEmpty: boolean; reason: string }) =>
			api.post(`${BASE}/contracts/restock`, v),
		"Contracts restocked"
	);

	return (
		<div className="space-y-3">
			<div className="flex gap-2">
				<ReasonDialog
					confirmLabel="Restock now"
					description="Replaces every player's contract offer and announces it in game."
					onConfirm={(reason) => restock.mutate({ onlyEmpty: false, reason })}
					title="Restock all contracts?"
					trigger={<Button busy={restock.isPending} size="sm" />}
				>
					Restock now
				</ReasonDialog>
				<ReasonDialog
					confirmLabel="Restock empty"
					description="Fills only players whose contract board is empty."
					onConfirm={(reason) => restock.mutate({ onlyEmpty: true, reason })}
					title="Restock empty contract boards?"
					trigger={
						<Button busy={restock.isPending} size="sm" variant="outline" />
					}
				>
					Restock empty only
				</ReasonDialog>
			</div>
			<ContractsConfigCard />
			<ContractRanksAdmin />
			<Section title="Contracts">
				{data.contracts.length === 0 ? (
					<SectionEmpty>No contracts.</SectionEmpty>
				) : (
					<StackTable stack="5xl">
						<TableHeader>
							<TableRow>
								<TableHead>Contract</TableHead>
								<TableHead className="text-right">Max</TableHead>
								<TableHead className="text-right">Chance</TableHead>
								<TableHead className="text-right">Expires</TableHead>
								<TableHead>Tasks</TableHead>
								<TableHead className="w-24">Enabled</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{data.contracts.map((c) => (
								<TableRow key={c.id}>
									<StackCell lead>{nameOf(c)}</StackCell>
									<StackCell className="text-right font-mono" label="Max">
										{c.maxQuantity}
									</StackCell>
									<StackCell className="text-right font-mono" label="Chance">
										{c.chance}%
									</StackCell>
									<StackCell className="text-right font-mono" label="Expires">
										{Math.round(c.expireSeconds / 3600)}h
									</StackCell>
									<StackCell label="Tasks">
										<div className="flex items-center gap-2">
											{(c.taskCount ?? 0) === 0 ? (
												<Badge variant="destructive">No tasks</Badge>
											) : (
												<span className="font-mono">{c.taskCount}</span>
											)}
											<Button
												onClick={() =>
													setEditing({
														acceptSound: c.acceptSound,
														id: c.id,
														name: nameOf(c),
													})
												}
												size="sm"
												variant="outline"
											>
												Edit
											</Button>
											<Button
												onClick={() =>
													setPlaying({ id: c.id, name: nameOf(c) })
												}
												size="sm"
												variant="outline"
											>
												Game settings
											</Button>
										</div>
									</StackCell>
									<StackCell label="Enabled">
										<EnabledSwitch
											enabled={c.enabled}
											onSwitch={(enabled) =>
												toggleContract.mutateAsync({ enabled, id: c.id })
											}
										/>
									</StackCell>
								</TableRow>
							))}
						</TableBody>
					</StackTable>
				)}
			</Section>
			<p className="text-muted-foreground text-xs">
				Contracts also restock every day by themselves. A contract without tasks
				is never offered.
			</p>
			{editing ? (
				<ContractTasksDialog
					acceptSound={editing.acceptSound}
					contractId={editing.id}
					name={editing.name}
					onOpenChange={(open) => {
						if (!open) {
							setEditing(null);
						}
					}}
					open
				/>
			) : null}
			{playing ? (
				<ContractMetaDialog
					contractId={playing.id}
					name={playing.name}
					onOpenChange={(open) => {
						if (!open) {
							setPlaying(null);
						}
					}}
				/>
			) : null}
		</div>
	);
}
