"use client";

import { TOURNAMENT_LIMITS } from "@hype/contracts/tournaments";
import { Button } from "@hype/ui/components/button";
import { FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { PlusIcon } from "lucide-react";
import { useId } from "react";

import { RewardItems } from "@/components/challenges/factory/reward-items";

import { type TierDraft, withTier } from "./draft";

const NOT_DIGIT = /\D/g;

function PlaceField({
	id,
	label,
	onChange,
	value,
}: {
	id: string;
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	return (
		<div className="space-y-1.5">
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<Input
				className="w-24 tabular-nums"
				id={id}
				inputMode="numeric"
				maxLength={4}
				onChange={(e) => onChange(e.target.value.replace(NOT_DIGIT, ""))}
				value={value}
			/>
		</div>
	);
}

/** The rewards per place in the tournament form (#108). */
export function RewardFields({
	maxQuantity,
	onChange,
	tiers,
}: {
	/** The most of one item the viewer may give. */
	maxQuantity: number;
	onChange: (tiers: TierDraft[]) => void;
	tiers: TierDraft[];
}) {
	const id = useId();
	const change = (key: string, patch: Partial<TierDraft>) =>
		onChange(
			tiers.map((tier) => (tier.key === key ? { ...tier, ...patch } : tier))
		);
	return (
		<div className="grid gap-2">
			{tiers.length > 0 ? (
				<ul className="grid gap-2">
					{tiers.map((tier, i) => (
						<li className="grid gap-3 rounded-lg bg-tint p-3" key={tier.key}>
							<div className="flex flex-wrap items-end gap-3">
								<PlaceField
									id={`${id}-${tier.key}-from`}
									label="From place"
									onChange={(from) => change(tier.key, { from })}
									value={tier.from}
								/>
								<PlaceField
									id={`${id}-${tier.key}-to`}
									label="To place"
									onChange={(to) => change(tier.key, { to })}
									value={tier.to}
								/>
								<Button
									aria-label={`Remove reward ${i + 1}`}
									className="ml-auto h-10 px-4"
									onClick={() =>
										onChange(tiers.filter(({ key }) => key !== tier.key))
									}
									type="button"
									variant="ghost"
								>
									Remove
								</Button>
							</div>
							<RewardItems
								maxQuantity={maxQuantity}
								onChange={(items) => change(tier.key, { items })}
								value={tier.items}
							/>
						</li>
					))}
				</ul>
			) : null}
			{tiers.length < TOURNAMENT_LIMITS.rewardTiersMax ? (
				<Button
					className="h-10 justify-self-start px-4"
					onClick={() => onChange(withTier(tiers))}
					type="button"
					variant="secondary"
				>
					<PlusIcon aria-hidden /> Add a reward
				</Button>
			) : null}
		</div>
	);
}
