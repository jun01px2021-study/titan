"use client";

import { EVENT_CONTRACTS_MAX } from "@hype/contracts/events";
import type { PlayerContractSummary } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { PlusIcon, XIcon } from "lucide-react";

import { dollars, STATUS_LABEL } from "@/components/player-contracts/format";

import type { EventForEdit } from "./types";

export type EventContractDialog = "copy" | "create" | "pick";
/** The contracts the editor may see, by id. */
export type KnownContracts = ReadonlyMap<string, PlayerContractSummary>;

export const knownContracts = (initial?: EventForEdit): KnownContracts =>
	new Map((initial?.contracts ?? []).map((c) => [c.id, c]));

/** "Live, $20 per completion, 3 of 5 left". */
export const contractLine = (contract: PlayerContractSummary) =>
	[
		STATUS_LABEL[contract.status],
		`${dollars(contract.rewardCents)} per completion`,
		`${contract.slotsLeft} of ${contract.slots} left`,
	].join(", ");

/**
 * The Workshop contracts of the event, in the event form: the list with
 * Remove, and the three ways to add one. The designer and the lists to pick
 * or copy from open in `EventContractDialogs`, outside the form.
 */
export function EventContractsField({
	ids,
	known,
	onOpen,
	onRemove,
}: {
	ids: string[];
	known: KnownContracts;
	onOpen: (dialog: EventContractDialog) => void;
	onRemove: (id: string) => void;
}) {
	const full = ids.length >= EVENT_CONTRACTS_MAX;
	return (
		<div className="space-y-3 md:col-span-2">
			<p className="text-muted-foreground text-sm">
				Set players something to do at your event. You build a contract with
				your own objectives and pay its rewards from your credits. It opens to
				players when you pay (new authors: after a staff review), not when the
				event starts.
			</p>
			{ids.length > 0 ? (
				<ul className="space-y-2">
					{ids.map((id) => {
						const contract = known.get(id);
						const name = contract?.name ?? "A contract from another host";
						return (
							<li
								className="flex items-center gap-3 rounded-lg bg-tint p-3"
								key={id}
							>
								<div className="min-w-0 flex-1">
									<p className="truncate font-medium text-sm">{name}</p>
									{contract ? (
										<p className="text-muted-foreground text-xs">
											{contractLine(contract)}
										</p>
									) : null}
								</div>
								<Button
									aria-label={`Remove ${name} from the event`}
									onClick={() => onRemove(id)}
									size="icon-sm"
									type="button"
									variant="ghost"
								>
									<XIcon />
								</Button>
							</li>
						);
					})}
				</ul>
			) : null}
			<div className="flex flex-wrap gap-2">
				<Button
					disabled={full}
					onClick={() => onOpen("create")}
					type="button"
					variant="secondary"
				>
					<PlusIcon />
					Create a contract
				</Button>
				<Button
					disabled={full}
					onClick={() => onOpen("pick")}
					type="button"
					variant="outline"
				>
					Add one of my contracts
				</Button>
				<Button
					disabled={full}
					onClick={() => onOpen("copy")}
					type="button"
					variant="outline"
				>
					Copy from a past event
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				Up to {EVENT_CONTRACTS_MAX} contracts. Save the event to link them.
				Removing one here does not cancel it.
			</p>
		</div>
	);
}
