"use client";

// A placed withdrawal of TF2 items, from the moment they are held to the
// trade on Steam, or the gems that came back and why (#524).

import type { ItemOrderStep } from "@hype/contracts/item-withdrawals";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	CircleCheckIcon,
	ExternalLinkIcon,
	type LucideIcon,
	PackageIcon,
	SearchCheckIcon,
	SendIcon,
	Undo2Icon,
} from "lucide-react";

import { CancelWithdrawalButton } from "../cancel-withdrawal";
import type { ExchangeOrder } from "../types";
import { ItemStrip } from "./item-strip";
import { ORDER_STEPS, STEPS_REACHED } from "./model";
import { ExactGems } from "./picks-panel";

const STEP: Record<
	ItemOrderStep,
	{ detail: string; icon: LucideIcon; title: string; tone: string }
> = {
	accepted: {
		detail: "The items are in your Steam backpack.",
		icon: CircleCheckIcon,
		title: "Delivered",
		tone: "text-success",
	},
	checking: {
		detail:
			"The items stay held for you. Staff look at the order before anything else happens.",
		icon: SearchCheckIcon,
		title: "Staff are checking your order",
		tone: "text-brand-text",
	},
	held: {
		detail:
			"Nobody else can take them. Staff check the order, then Titan Bot sends you a Steam trade offer.",
		icon: PackageIcon,
		title: "Your items are held",
		tone: "text-brand-text",
	},
	returned: {
		detail: "The items were not handed over.",
		icon: Undo2Icon,
		title: "Your gems are back",
		tone: "text-muted-foreground",
	},
	sent: {
		detail:
			"Accept it on Steam to get your items. If you don't, your gems come back.",
		icon: SendIcon,
		title: "Trade offer sent",
		tone: "text-brand-text",
	},
};

/** Items held, offer sent, accepted: how far the order got. */
function OrderSteps({ step }: { step: ItemOrderStep }) {
	const reached = STEPS_REACHED[step];
	const returned = step === "returned";
	return (
		<ol className="grid grid-cols-3 gap-1.5">
			{ORDER_STEPS.map((label, index) => {
				const done = index < reached;
				const last = index === ORDER_STEPS.length - 1;
				const text = returned && last ? "Gems returned" : label;
				return (
					<li className="min-w-0 space-y-1.5" key={label}>
						<span
							className={cn(
								"block h-1.5 rounded-full",
								done ? "bg-brand" : "bg-tint-strong",
								done && returned && "bg-foreground/30",
								index === reached - 1 &&
									reached < ORDER_STEPS.length &&
									"motion-safe:animate-pulse"
							)}
						/>
						<span
							className={cn(
								"block truncate text-xs",
								done ? "text-foreground" : "text-muted-foreground"
							)}
						>
							{text}
						</span>
					</li>
				);
			})}
		</ol>
	);
}

/** Opens the offer on Steam; nothing while there is none to accept. */
export function TradeOfferLink({
	className,
	order,
	size = "lg",
}: {
	className?: string;
	order: ExchangeOrder;
	size?: "lg" | "xs";
}) {
	const { delivery } = order;
	if (!(delivery?.offerId && delivery.step === "sent")) {
		return null;
	}
	return (
		<Button
			className={className}
			nativeButton={false}
			render={
				<a
					href={`https://steamcommunity.com/tradeoffer/${delivery.offerId}/`}
					rel="noopener noreferrer"
					target="_blank"
				/>
			}
			size={size}
		>
			Open trade offer
			<ExternalLinkIcon data-icon="inline-end" />
		</Button>
	);
}

export function ItemOrderCard({ order }: { order: ExchangeOrder }) {
	if (!order.delivery) {
		return null;
	}
	const { reason, step } = order.delivery;
	const { detail, icon: Icon, title, tone } = STEP[step];
	return (
		<section
			aria-label={title}
			className="space-y-3 rounded-2xl bg-card p-4 shadow-sm"
			data-order-step={step}
		>
			<div className="flex items-start gap-3">
				<span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-tint-strong">
					<Icon aria-hidden className={cn("size-5", tone)} />
				</span>
				<div className="min-w-0 flex-1 space-y-1">
					<div className="flex flex-wrap items-baseline justify-between gap-x-3">
						<h3 className="font-semibold" role="status">
							{title}
						</h3>
						<ExactGems
							className="text-muted-foreground text-sm"
							value={order.gemsSpent}
						/>
					</div>
					<p className="text-muted-foreground text-sm">{reason ?? detail}</p>
				</div>
			</div>
			<OrderSteps step={step} />
			<ItemStrip items={order.items ?? []} />
			<TradeOfferLink className="w-full" order={order} />
			{order.cancellable ? <CancelWithdrawalButton orderId={order.id} /> : null}
		</section>
	);
}
