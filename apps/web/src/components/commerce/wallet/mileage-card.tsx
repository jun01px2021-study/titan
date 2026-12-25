"use client";

import type { MileageSummary } from "@hype/contracts/mileage-api";
import { MilestoneIcon } from "lucide-react";
import type { Route } from "next";

import {
	nextReward,
	useMileage,
} from "@/components/commerce/mileage/use-mileage";
import { formatNumberFull } from "@/lib/format";
import type { Me } from "@/lib/types";

import type { PocketCard } from "./pocket-wallet";
import { CardFace, type CardStat } from "./wallet-card-body";
import "@/pocket-wallet.css";

/** Shown while the figures are loading or could not be read. */
const NONE = "…";

const EMPTY = { balance: 0, earned: 0, spent: 0 };

/** How far the balance is on its way to the next look. */
function meterOf(data: MileageSummary | undefined) {
	const next = data ? nextReward(data) : undefined;
	if (!data) {
		return { ratio: 0, text: "" };
	}
	if (!next) {
		return { ratio: 1, text: "Enough for every look left" };
	}
	return {
		ratio: data.balance / next.cost,
		text: `${formatNumberFull(data.balance)} of ${formatNumberFull(next.cost)} for the next look`,
	};
}

/**
 * Mileage in the wallet (#326): loyalty points for days played. It is no
 * currency, so it has no exchange and no send.
 */
export function useMileageCard(
	me: Me | null | undefined,
	onNavigate?: () => void
): PocketCard {
	const { data } = useMileage(Boolean(me));
	const figures = me ? data : EMPTY;
	const show = (n: number | undefined) =>
		n === undefined ? NONE : formatNumberFull(n);
	const amount = show(figures?.balance);
	const full = figures ? `${amount} Mileage` : "Mileage";
	const meter = meterOf(me ? data : undefined);
	const stats: CardStat[] = [
		{ label: "Earned", value: show(figures?.earned) },
		{ label: "Spent", value: show(figures?.spent) },
	];
	if (me && data) {
		stats.push({
			label: "Today",
			title: "Today counts once you have played long enough",
			tone: data.today.paid ? "up" : "flat",
			value: data.today.paid ? "Counted" : `${data.today.minutes} min`,
		});
	}
	return {
		body: (
			<CardFace
				actions={[
					me
						? { href: "/mileage" as Route, label: "Looks and history" }
						: { href: "/login" as Route, label: "Sign in" },
				]}
				amount={amount}
				amountFull={full}
				meter={{ label: "Progress to the next look", ...meter }}
				note="Points for days played"
				onNavigate={onNavigate}
				stats={stats}
			/>
		),
		color: "#0f5a63",
		head: (
			<>
				<MilestoneIcon aria-hidden="true" className="pw-icon" />
				<span className="pw-name">Mileage</span>
				<span className="pw-short" title={full}>
					{amount}
				</span>
			</>
		),
		id: "mileage",
		name: "Mileage",
		summary: `Mileage card, ${full}`,
	};
}
