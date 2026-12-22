"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";

import { SAMPLE_RECENT_LEDGER } from "./exchange-sample";
import { GiftsPanel } from "./gifts-panel";
import { LedgerRows } from "./ledger-rows";
import { ProfitPanel } from "./profit-panel";
import type { CursorPage, LedgerItem } from "./types";

const RECENT = 8;

function RecentHistory() {
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () =>
			api.get<CursorPage<LedgerItem>>("/api/commerce/ledger", {
				limit: RECENT,
			}),
		queryKey: ["commerce", "ledger", "recent"],
	});
	return (
		<section aria-labelledby="history-heading" className="space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2
					className="font-display font-extrabold text-xl uppercase"
					id="history-heading"
				>
					Latest activity
				</h2>
				<Button
					nativeButton={false}
					render={<Link href="/bank/history" />}
					size="sm"
					variant="secondary"
				>
					Full ledger
				</Button>
			</div>
			<QueryView
				data={data}
				empty={
					<p className="rounded-xl bg-card px-4 py-6 text-muted-foreground text-sm">
						Nothing has changed yet. XP, rewards, purchases, market sales,
						trades and conversions are listed here as they happen.
					</p>
				}
				error={error}
				errorTitle="Couldn't load your history"
				isEmpty={(page) => page.items.length === 0}
				label="Loading your latest activity"
				loading={isPending}
				onRetry={() => refetch()}
				sample={SAMPLE_RECENT_LEDGER}
			>
				{(page) => <LedgerRows items={page.items} showBalance={false} />}
			</QueryView>
		</section>
	);
}

/**
 * The exchange dashboard: the leather wallet first (the page's one big idea:
 * what you have and where it is heading, #968), then profit, sends and
 * gifts, and the latest wallet activity. On wide screens the wallet heads
 * the narrow right column, above the activity.
 */
export function ExchangeDashboard() {
	return (
		<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
			<CurrencyWallet className="mx-auto w-full max-w-md xl:col-start-2 xl:row-start-1" />
			<div className="space-y-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
				<ProfitPanel />
				<GiftsPanel />
			</div>
			<div className="xl:col-start-2">
				<RecentHistory />
			</div>
		</div>
	);
}
