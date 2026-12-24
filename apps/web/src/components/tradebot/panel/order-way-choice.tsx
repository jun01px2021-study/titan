"use client";

import type { BotOffersOff, BotOrderWay } from "@hype/contracts/bot-exchange";
import { Label } from "@hype/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";

import { NO_OFFER_TEXT } from "./bot-offer-view";

/** Asked before an order paid with keys or metal: who makes the Steam offer. */
export function OrderWayChoice({
	onWay,
	way,
	whyNot,
}: {
	onWay: (way: BotOrderWay) => void;
	way: BotOrderWay;
	/** Why the bot can't send offers right now; null = it can. */
	whyNot: BotOffersOff | null;
}) {
	const options = [
		{
			hint: whyNot
				? NO_OFFER_TEXT[whyNot]
				: "You only accept it on Steam. It asks for exactly these items.",
			label: "Let the bot send an offer (recommended)",
			off: whyNot !== null,
			value: "bot",
		},
		{
			hint: "You put exactly these items in a Steam offer, with your order code.",
			label: "I'll send it myself",
			off: false,
			value: "self",
		},
	] as const;
	return (
		<fieldset className="space-y-2" data-order-way={way}>
			<legend className="mb-2 px-1 font-medium text-sm">
				How do you want to trade?
			</legend>
			<RadioGroup
				onValueChange={(value) => onWay(value === "self" ? "self" : "bot")}
				value={way}
			>
				{options.map((option) => (
					<Label
						className="flex items-start gap-3 rounded-lg bg-tint p-3 font-normal has-data-checked:bg-tint-strong"
						key={option.value}
					>
						<RadioGroupItem
							className="mt-0.5"
							disabled={option.off}
							value={option.value}
						/>
						<span className="space-y-0.5">
							<span className="block font-medium">{option.label}</span>
							<span className="block text-muted-foreground text-xs">
								{option.hint}
							</span>
						</span>
					</Label>
				))}
			</RadioGroup>
		</fieldset>
	);
}
