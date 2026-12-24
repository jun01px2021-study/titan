"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";

import { SAMPLE_RECENT_LEDGER } from "@/components/commerce/exchange/exchange-sample";
import { LedgerRows } from "@/components/commerce/exchange/ledger-rows";
import type {
	CursorPage,
	LedgerItem,
} from "@/components/commerce/exchange/types";
import { QueryView } from "@/components/site/query-state";
import { SectionTitle } from "@/components/site/section-title";
import { api } from "@/lib/api-client";

import { LEDGER_KEY } from "./query-keys";

const LATEST = 5;

/** The newest ticket rows of the ledger every currency shares. */
export function TicketLatest() {
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () =>
			api.get<CursorPage<LedgerItem>>("/api/commerce/ledger", {
				currency: "tickets",
				limit: LATEST,
			}),
		queryKey: [...LEDGER_KEY, "latest", "tickets"],
	});
	return (
		<section
			aria-labelledby="latest-heading"
			className="space-y-3"
			id="tickets-history"
		>
			<SectionTitle
				action={
					<Button
						nativeButton={false}
						render={<Link href={"/bank/history?currency=tickets" as Route} />}
						size="sm"
						variant="secondary"
					>
						Full ledger
					</Button>
				}
				id="latest-heading"
			>
				Latest entries
			</SectionTitle>
			<QueryView
				data={data}
				empty={
					<p className="rounded-xl bg-card px-4 py-6 text-muted-foreground text-sm">
						No tickets yet. Your first approved report or accepted Workshop item
						shows here.
					</p>
				}
				error={error}
				errorTitle="Couldn't load your ticket entries"
				isEmpty={(page) => page.items.length === 0}
				label="Loading your ticket entries"
				loading={isPending}
				onRetry={() => refetch()}
				sample={SAMPLE_RECENT_LEDGER}
			>
				{(page) => <LedgerRows items={page.items} />}
			</QueryView>
		</section>
	);
}
