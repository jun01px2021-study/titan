"use client";

import { REWARD_TICKET_DEFAULTS } from "@hype/contracts/reward-ticket-limits";
import type { RewardTicketSummary } from "@hype/contracts/reward-tickets";
import type { ProfileActivity } from "@hype/contracts/social";
import {
	boostTimeLeft,
	welcomeBonusText,
} from "@hype/contracts/welcome-boost-time";
import { useQuery } from "@tanstack/react-query";
import { TicketIcon } from "lucide-react";
import type { Route } from "next";

import {
	CurrencyAmount,
	withCurrency,
} from "@/components/core/currency-amount";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { api } from "@/lib/api-client";
import { formatDate, formatNumber, formatNumberFull } from "@/lib/format";
import type { Me } from "@/lib/types";

import type { PocketCard } from "./pocket-wallet";
import { CardFace, type CardStat, SparkStat } from "./wallet-card-body";

/** Days of XP on the XP card's line and in its total. */
const XP_DAYS = 30;
const DAY_MS = 86_400_000;
/** Shown while a figure is still loading or could not be read. */
const NONE = "—";

/** Signed out: no tickets, the default price. */
const NO_TICKETS: RewardTicketSummary = {
	balance: 0,
	earned: 0,
	plusLifetime: false,
	plusUntil: null,
	settings: { ...REWARD_TICKET_DEFAULTS },
	spent: 0,
};

function titanPlus(summary: RewardTicketSummary): string {
	if (summary.plusLifetime) {
		return "Lifetime";
	}
	const until = summary.plusUntil ? new Date(summary.plusUntil) : null;
	return until && until.getTime() > Date.now() ? formatDate(until) : "None";
}

/**
 * Reward tickets (#968): the balance, how close it is to the next Titan+
 * redemption, earned, spent and Titan+ time. Same data as /inventory/tickets.
 */
function ticketsCard(
	summary: RewardTicketSummary | undefined,
	onNavigate?: () => void
): PocketCard {
	const { redeemCost: cost, redeemDays: days } =
		summary?.settings ?? REWARD_TICKET_DEFAULTS;
	const balance = summary?.balance ?? 0;
	const full = summary ? `${formatNumberFull(balance)} tickets` : NONE;
	const short = summary ? formatNumber(balance) : NONE;
	const stats: CardStat[] = [
		{ label: "Earned", value: summary ? formatNumber(summary.earned) : NONE },
		{ label: "Spent", value: summary ? formatNumber(summary.spent) : NONE },
		{ label: "Titan+", value: summary ? titanPlus(summary) : NONE },
	];
	return {
		body: (
			<CardFace
				actions={[
					{ href: "/inventory/tickets" as Route, label: "Redeem" },
					{
						href: "/inventory/tickets#tickets-history" as Route,
						label: "History",
					},
				]}
				amount={short}
				amountFull={full}
				meter={{
					label: "Tickets toward the next Titan+ redemption",
					ratio: summary?.plusLifetime ? 1 : balance / cost,
					text: summary?.plusLifetime
						? "Lifetime Titan+: nothing to redeem"
						: `${Math.min(balance, cost)} of ${cost} tickets for ${days} days of Titan+`,
				}}
				note={`${cost} tickets = ${days} days of Titan+`}
				onNavigate={onNavigate}
				stats={stats}
			/>
		),
		color: "#8a2a4f",
		head: (
			<>
				<TicketIcon aria-hidden="true" className="pw-icon" />
				<span className="pw-name">Reward tickets</span>
				<span className="pw-short" title={full}>
					{short}
				</span>
			</>
		),
		id: "tickets",
		name: "Reward tickets",
		summary: `Reward tickets card, ${full}`,
	};
}

/** XP per UTC day for the last `XP_DAYS` days, oldest first, ending on `to`. */
function xpSeries(activity: ProfileActivity): number[] {
	const byDay = new Map(activity.days.map((day) => [day.date, day.xp ?? 0]));
	const end = Date.parse(`${activity.to}T00:00:00Z`);
	return Array.from({ length: XP_DAYS }, (_, i) => {
		const date = new Date(end - (XP_DAYS - 1 - i) * DAY_MS);
		return byDay.get(date.toISOString().slice(0, 10)) ?? 0;
	});
}

/** The welcome boost (#1716), with the time left as `!boosts` shows it. */
function boostNotes(me: Me | null | undefined): string[] {
	const boost = me?.welcomeBoost;
	const left = boost ? boostTimeLeft(boost.until, Date.now()) : "";
	if (!(boost && left)) {
		return [];
	}
	const note = `${welcomeBonusText(boost.pct, boost.creditPct)}, ${left} left`;
	return boost.creditsLocked
		? [note, "You can send or trade credits when the boost ends"]
		: [note];
}

/**
 * XP (#968): the level, progress to the next one, XP earned today (UTC days,
 * as the profile's activity graph counts them) and over the last 30 days.
 */
function xpCard(
	me: Me | null | undefined,
	activity: ProfileActivity | undefined,
	onNavigate?: () => void
): PocketCard {
	const steamId = me?.profile?.steamId ?? me?.user.steamId ?? null;
	const level = me?.level ?? 0;
	const progress = me?.levelProgress ?? 0;
	const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
	const series = me && activity ? xpSeries(activity) : [];
	const today = series.at(-1) ?? 0;
	const total = series.reduce((sum, xp) => sum + xp, 0);
	const known = !me || Boolean(activity);
	const amount = me ? (
		`Level ${level}`
	) : (
		<CurrencyAmount amount={0} currency="xp" />
	);
	const full = me
		? `Level ${level}, ${percent}% of the way to level ${level + 1}`
		: "0 XP";
	const stats: CardStat[] = [
		{
			label: "Today",
			title: "XP earned since 00:00 UTC",
			tone: today > 0 ? "up" : "flat",
			value: known ? (
				<CurrencyAmount amount={today} currency="xp" sign="+" />
			) : (
				NONE
			),
		},
		{
			label: `${XP_DAYS}d XP`,
			value: known ? <CurrencyAmount amount={total} currency="xp" /> : NONE,
		},
		{
			className: "pw-spark",
			label: `${XP_DAYS} days`,
			value: <SparkStat series={series} />,
		},
	];
	const score = me?.profile?.score;
	const inAll =
		score === undefined ? undefined : `${formatNumberFull(score)} XP in all`;
	return {
		body: (
			<CardFace
				actions={[
					steamId
						? { href: `/u/${steamId}` as Route, label: "Profile" }
						: { href: "/login" as Route, label: "Sign in" },
				]}
				amount={amount}
				amountFull={full}
				meter={{
					label: "Progress to the next level",
					ratio: progress,
					text: me ? `${percent}% of the way to level ${level + 1}` : "0%",
				}}
				note={withCurrency(
					[...boostNotes(me), inAll].filter(Boolean).join(" · ") || undefined
				)}
				onNavigate={onNavigate}
				stats={stats}
			/>
		),
		color: "#5b3a9a",
		head: (
			<>
				<CurrencyIcon className="pw-icon" currency="xp" />
				<span className="pw-name">XP</span>
				<span className="pw-short" title={full}>
					{me ? `Lv ${level}` : "0"}
				</span>
			</>
		),
		id: "xp",
		name: "XP",
		summary: `XP card, ${full}`,
	};
}

/**
 * The Reward tickets and XP cards that follow the three currency cards in the
 * wallet. Signed out both read 0; a figure still loading reads "—".
 */
export function useExtraCards(
	me: Me | null | undefined,
	onNavigate?: () => void
): PocketCard[] {
	const signedIn = Boolean(me);
	const steamId = me?.profile?.steamId ?? me?.user.steamId ?? null;
	const tickets = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<RewardTicketSummary>("/api/commerce/tickets"),
		queryKey: ["commerce", "tickets"],
	});
	const activity = useQuery({
		enabled: Boolean(steamId),
		queryFn: () =>
			api.get<ProfileActivity>(`/api/social/profiles/${steamId}/activity`),
		queryKey: ["social", "activity", steamId],
		staleTime: 5 * 60_000,
	});
	return [
		ticketsCard(signedIn ? tickets.data : NO_TICKETS, onNavigate),
		xpCard(me, activity.data, onNavigate),
	];
}
