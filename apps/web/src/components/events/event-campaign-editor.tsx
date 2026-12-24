"use client";

// The contracts of an event's campaign and its settings (#1495). The event
// form loads this file when the campaign has a contract: most events have none.
import { EVENT_CAMPAIGN_LIMITS as L } from "@hype/contracts/event-campaign-limits";
import type { PlayerContractOptions } from "@hype/contracts/player-contracts";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Textarea } from "@hype/ui/components/textarea";

import { PictureField } from "@/components/core/picture-field";

import {
	CampaignContract,
	FixedContract,
	rewardLine,
} from "./event-campaign-contract";
import {
	type CampaignDraft,
	type ContractDraft,
	movedContract,
} from "./event-campaign-draft";
import {
	CampaignRewards,
	type RewardGiver,
	RewardPlayers,
	useRewardGiver,
} from "./event-campaign-rewards";
import { FieldBox } from "./event-form-fields";

/** The contracts in order, each a row that opens for editing. */
export function CampaignContracts({
	draft,
	hours,
	maxQuantity,
	onChange,
	onOpen,
	openKey,
	options,
}: {
	draft: CampaignDraft;
	hours: number;
	/** As in `EventCampaignField`. */
	maxQuantity: number;
	onChange: (contracts: ContractDraft[]) => void;
	onOpen: (key: string | null) => void;
	/** The contract that is open for editing. */
	openKey: string | null;
	options: PlayerContractOptions | null;
}) {
	const { contracts, fixed } = draft;
	const giver = useRewardGiver(draft, maxQuantity);
	return (
		<ol className="space-y-2 md:col-span-2">
			{contracts.map((contract, index) =>
				fixed ? (
					<FixedContract
						contract={contract}
						hours={hours}
						index={index}
						key={contract.key}
					/>
				) : (
					<CampaignContract
						contract={contract}
						count={contracts.length}
						giver={giver}
						hours={hours}
						index={index}
						key={contract.key}
						onChange={(next) =>
							onChange(contracts.map((c) => (c.key === next.key ? next : c)))
						}
						onMove={(by) => onChange(movedContract(contracts, index, by))}
						onRemove={() =>
							onChange(contracts.filter((c) => c.key !== contract.key))
						}
						onToggle={() =>
							onOpen(openKey === contract.key ? null : contract.key)
						}
						open={openKey === contract.key}
						options={options}
					/>
				)
			)}
		</ol>
	);
}

const finishLabel = (count: number, total: number) =>
	count === total ? `All ${total} contracts` : `${count} of ${total} contracts`;

/** What the campaign pays on top of its contracts, and for how many of them. */
function FinishReward({
	draft,
	giver,
	onChange,
}: {
	draft: CampaignDraft;
	giver: RewardGiver;
	onChange: (patch: Partial<CampaignDraft>) => void;
}) {
	const total = draft.contracts.length;
	const counts = Array.from({ length: total }, (_, i) => total - i);
	return (
		<fieldset className="space-y-3 md:col-span-2">
			<legend className="font-medium text-sm">
				Reward for finishing the campaign
			</legend>
			<CampaignRewards
				giver={giver}
				onChange={(finishRewards) => onChange({ finishRewards })}
				value={draft.finishRewards}
			/>
			{draft.finishRewards.length > 0 && total > 1 ? (
				<FieldBox htmlFor="campaign-count" label="Players must finish">
					<OptionSelect
						id="campaign-count"
						onValueChange={(value) => {
							const count = Number(value);
							onChange({ finishCount: count === total ? 0 : count });
						}}
						options={counts.map((count) => ({
							label: finishLabel(count, total),
							value: String(count),
						}))}
						value={String(
							draft.finishCount > 0 && draft.finishCount < total
								? draft.finishCount
								: total
						)}
					/>
				</FieldBox>
			) : null}
		</fieldset>
	);
}

/** The name, description and picture; they can change at any time. */
function CampaignText({
	draft,
	onChange,
	title,
}: {
	draft: CampaignDraft;
	onChange: (patch: Partial<CampaignDraft>) => void;
	title: string;
}) {
	return (
		<>
			<FieldBox
				htmlFor="campaign-name"
				label="Campaign name"
				note="Leave empty to use the title of the event."
			>
				<Input
					id="campaign-name"
					maxLength={L.nameMax}
					onChange={(e) => onChange({ name: e.target.value })}
					placeholder={title.trim().slice(0, L.nameMax)}
					value={draft.name}
				/>
			</FieldBox>
			<FieldBox
				htmlFor="campaign-image"
				label="Campaign picture"
				note="Leave empty to use the banner of the event."
			>
				<PictureField
					id="campaign-image"
					onChange={(image) => onChange({ image })}
					value={draft.image}
				/>
			</FieldBox>
			<FieldBox
				htmlFor="campaign-description"
				label="Campaign description"
				wide
			>
				<Textarea
					id="campaign-description"
					maxLength={L.descriptionMax}
					onChange={(e) => onChange({ description: e.target.value })}
					rows={2}
					value={draft.description}
				/>
			</FieldBox>
		</>
	);
}

/** The name, the picture, what finishing it all pays, and Remove. */
export function CampaignSettings({
	draft,
	maxQuantity,
	onChange,
	title,
}: {
	draft: CampaignDraft;
	/** As in `EventCampaignField`. */
	maxQuantity: number;
	onChange: (draft: CampaignDraft | null) => void;
	title: string;
}) {
	const { finishRewards, fixed } = draft;
	const giver = useRewardGiver(draft, maxQuantity);
	const patch = (next: Partial<CampaignDraft>) =>
		onChange({ ...draft, ...next });
	return (
		<>
			<CampaignText draft={draft} onChange={patch} title={title} />
			{giver && !fixed ? (
				<FinishReward draft={draft} giver={giver} onChange={patch} />
			) : null}
			{giver?.held && !fixed ? (
				<RewardPlayers draft={draft} held={giver.held} onChange={patch} />
			) : null}
			{fixed && finishRewards.length > 0 ? (
				<p className="text-sm md:col-span-2">
					Reward for finishing the campaign: {rewardLine(finishRewards)}
				</p>
			) : null}
			<div className="md:col-span-2">
				<Button
					onClick={() => onChange(null)}
					size="sm"
					type="button"
					variant="outline"
				>
					Remove the campaign
				</Button>
			</div>
		</>
	);
}
