import type { BotItem, BotProduct } from "@hype/contracts/bot-exchange";
import { ArrowRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CardArt } from "@/components/site/card-art";

import { itemArt, PRODUCT_ART } from "./view";

function Side({
	art,
	label,
	text,
}: {
	art: string;
	label: string;
	text: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:gap-3 sm:text-left">
			<CardArt className="bg-transparent" size="sm" src={art} />
			<div className="min-w-0">
				<p className="text-muted-foreground text-xs">{label}</p>
				<p className="font-display font-extrabold text-base tabular-nums leading-tight sm:text-lg">
					{text}
				</p>
			</div>
		</div>
	);
}

/** Both sides of one trade: the pile to send and what it becomes. */
export function TradeSides({
	count,
	get,
	give,
	giveText,
	want,
}: {
	/** How many items (sets the size of the pile). */
	count: number;
	get: ReactNode;
	give: BotItem;
	giveText: string;
	want: BotProduct;
}) {
	return (
		<div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-tint p-3 sm:gap-4 sm:p-4">
			<Side art={itemArt(give, count)} label="You give" text={giveText} />
			<ArrowRightIcon
				aria-hidden="true"
				className="size-5 text-muted-foreground"
			/>
			<Side art={PRODUCT_ART[want]} label="You get" text={get} />
		</div>
	);
}
