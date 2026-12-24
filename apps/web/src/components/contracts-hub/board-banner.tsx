"use client";

import { useState } from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { BoardHandler } from "@/components/merchants/merchants";

import { tabVars } from "./board-tabs";
import type { BoardTab } from "./hub-tabs";
import type { ContractsHub } from "./types";

/** What the Handler says about a tab; the limit comes from its contracts. */
function lines(tab: BoardTab, limit: string | null): string[] {
	if (tab === "side") {
		return [
			"Hey kid. Need help with something. Won't be long.",
			...(limit ? [`Within ${limit}.`] : []),
		];
	}
	if (tab === "elite") {
		return ["Blood involved in this one."];
	}
	return [
		...(limit
			? [`Contracts here are expected to be completed within ${limit}.`]
			: []),
		"Stakes are high, kid. You got this.",
	];
}

/** "1 of 6 sides today": the day's limit on side contracts. */
function SidesToday({ side }: Pick<ContractsHub, "side">) {
	return (
		<p className="w-fit shrink-0 rounded-xl border-(--tab) border-2 px-3 py-2 text-xs leading-tight">
			<span className="block font-display font-extrabold text-lg uppercase tabular-nums leading-none">
				{side.today} of {side.perDay}
			</span>
			side contracts today
		</p>
	);
}

/**
 * The open tab's banner: what is asked for here and by when, with the Handler
 * at its right end. What he has to say about the player's own contracts
 * (#1602) is the small line under it; its room is kept, so nothing moves.
 * `still` keeps the place without him, for the loading page.
 */
export function BoardBanner({
	hub,
	limit,
	still = false,
	tab,
}: {
	hub: ContractsHub;
	limit: string | null;
	still?: boolean;
	tab: BoardTab;
}) {
	const [said, setSaid] = useState("");
	return (
		<section
			aria-label="The Handler"
			className="flex items-stretch gap-3 overflow-hidden rounded-2xl border-(--tab) border-2 bg-(--tab)/10 pl-4 sm:pl-6"
			style={tabVars(tab)}
		>
			<div className="flex min-w-0 flex-1 flex-col justify-center gap-2 py-4">
				<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
					<p className="min-w-0 max-w-xl text-pretty font-semibold text-base leading-snug sm:grow sm:basis-72 sm:text-xl">
						{lines(tab, limit).join(" ")}
					</p>
					{tab === "side" ? <SidesToday side={hub.side} /> : null}
				</div>
				<p
					className="line-clamp-4 min-h-15 text-muted-foreground text-sm lg:line-clamp-2 lg:min-h-10"
					role="status"
				>
					<CurrencyText>{said}</CurrencyText>
				</p>
			</div>
			<div className="h-36 w-24 shrink-0 self-end sm:h-40 sm:w-36">
				{still ? null : <BoardHandler onSay={setSaid} tab={tab} />}
			</div>
		</section>
	);
}
