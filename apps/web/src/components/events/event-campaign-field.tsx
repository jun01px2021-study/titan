"use client";

// The contracts of an event, in the event form (#1495). They are the event's
// own campaign: they count on the event's server only, a player gets them by
// joining that server while the event runs, and they close when it ends.
// There is nothing to pay and no code to type.
import { EVENT_CAMPAIGN_LIMITS as L } from "@hype/contracts/event-campaign-limits";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { CopyIcon, PlusIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { TemplatePicker } from "@/components/player-contracts/designer/template-picker";
import type { ContractTemplate } from "@/components/player-contracts/designer/templates";
import { api } from "@/lib/api-client";

import {
	blankContract,
	type CampaignDraft,
	hasContracts,
	withContracts,
	withPastEvent,
	withTemplate,
} from "./event-campaign-draft";
import { LoadFailed, Note, PastContracts } from "./event-contract-lists";

// Loaded with the first contract: the task designer and the item picker are
// most of the form's weight, and most events have no contracts.
const CampaignContracts = dynamic(
	() => import("./event-campaign-editor").then((m) => m.CampaignContracts),
	{
		loading: () => <Skeleton className="h-16 md:col-span-2" />,
		ssr: false,
	}
);
const CampaignSettings = dynamic(
	() => import("./event-campaign-editor").then((m) => m.CampaignSettings),
	{
		loading: () => <Skeleton className="h-40 md:col-span-2" />,
		ssr: false,
	}
);

/** The element the form moves focus to when the campaign has a problem. */
export const CAMPAIGN_FIELD_ID = "event-campaign";

const INTRO =
	"Give players something to do at your event. The contracts count on the event's server only. Players get them by joining that server while the event runs, and they close when the event ends.";

/** A blank contract, a template, or the contracts of a past event. */
function AddContracts({
	full,
	onBlank,
	onCopy,
	onTemplate,
	options,
}: {
	full: boolean;
	onBlank: () => void;
	onCopy: () => void;
	onTemplate: (template: ContractTemplate) => void;
	options: PlayerContractOptions | null;
}) {
	return (
		<div className="flex flex-wrap items-center gap-2 md:col-span-2">
			<Button
				disabled={full || !options}
				onClick={onBlank}
				size="sm"
				type="button"
			>
				<PlusIcon />
				Add a contract
			</Button>
			{options && !full ? (
				<TemplatePicker modules={options.modules} onPick={onTemplate} />
			) : null}
			<Button
				disabled={full || !options}
				onClick={onCopy}
				size="sm"
				type="button"
				variant="outline"
			>
				<CopyIcon />
				Copy from a past event
			</Button>
			{full ? (
				<p className="text-muted-foreground text-xs">
					A campaign has at most {L.contractsMax} contracts.
				</p>
			) : null}
		</div>
	);
}

const STARTED_NOTE =
	"A player already has this campaign, so its contracts and rewards stay as they are. You can still change its name, description and picture.";
const LOCKED_NOTE =
	"Someone else gives the rewards of this campaign from their own items, so only they can change its contracts and rewards. You can still change its name, description and picture.";

export function EventCampaignField({
	draft,
	error,
	hours,
	maxQuantity,
	onChange,
	title,
}: {
	/** null: the event has no campaign. */
	draft: CampaignDraft | null;
	/** Why the form could not be saved, when it is about the campaign. */
	error: ReactNode;
	/** How long the event runs. */
	hours: number;
	/**
	 * The most of one reward item from the catalogue. 0: the viewer is not
	 * staff and gives items of their own.
	 */
	maxQuantity: number;
	onChange: (draft: CampaignDraft | null) => void;
	/** The title of the event: the name a campaign has without its own. */
	title: string;
}) {
	const [copying, setCopying] = useState(false);
	/** The contract that is open for editing. */
	const [openKey, setOpenKey] = useState<string | null>(null);
	const optionsQuery = useQuery({
		queryFn: () =>
			api.get<PlayerContractOptions>("/api/player-contracts/options"),
		queryKey: ["player-contracts", "options"],
	});
	const options = optionsQuery.data ?? null;
	const contracts = draft?.contracts ?? [];
	const fixed = draft?.fixed ?? false;
	const fixedNote = draft?.locked ? LOCKED_NOTE : STARTED_NOTE;
	const addBlank = () => {
		const contract = options && blankContract(options.modules);
		if (contract) {
			onChange(withContracts(draft, [contract]));
			setOpenKey(contract.key);
		}
	};

	return (
		<div
			className="grid gap-4 outline-none md:col-span-2 md:grid-cols-2"
			id={CAMPAIGN_FIELD_ID}
			tabIndex={-1}
		>
			<p className="text-muted-foreground text-sm md:col-span-2">{INTRO}</p>
			{fixed ? (
				<div className="md:col-span-2">
					<Note>{fixedNote}</Note>
				</div>
			) : null}
			{hasContracts(draft) ? (
				<CampaignContracts
					draft={draft}
					hours={hours}
					maxQuantity={maxQuantity}
					onChange={(next) => onChange({ ...draft, contracts: next })}
					onOpen={setOpenKey}
					openKey={openKey}
					options={options}
				/>
			) : null}
			{fixed ? null : (
				<AddContracts
					full={contracts.length >= L.contractsMax}
					onBlank={addBlank}
					onCopy={() => setCopying(true)}
					onTemplate={(template) => onChange(withTemplate(draft, template))}
					options={options}
				/>
			)}
			{optionsQuery.isError ? (
				<div className="md:col-span-2">
					<LoadFailed onRetry={() => optionsQuery.refetch()} />
				</div>
			) : null}
			{error ? <div className="md:col-span-2">{error}</div> : null}
			{hasContracts(draft) ? (
				<CampaignSettings
					draft={draft}
					maxQuantity={maxQuantity}
					onChange={onChange}
					title={title}
				/>
			) : null}
			<PickerShell
				description="Its contracts are added to this event. You can change them after."
				onOpenChange={setCopying}
				open={copying}
				title="Copy from a past event"
			>
				<PastContracts
					onPick={(event) => {
						if (options) {
							onChange(withPastEvent(draft, event, options, maxQuantity > 0));
						}
						setCopying(false);
					}}
				/>
			</PickerShell>
		</div>
	);
}
