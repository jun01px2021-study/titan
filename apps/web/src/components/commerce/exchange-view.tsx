"use client";

import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { BANK_PAGES, type BankTab } from "@/config/bank-pages";
import { api } from "@/lib/api-client";

import { ExchangeDashboard } from "./exchange/dashboard";
import { useCommerceMeta } from "./hooks";
import { ExchangeTabLazy } from "./swap/exchange-tab-lazy";
import type { ExchangeOverview } from "./types";
import { WithdrawTabLazy } from "./withdraw/withdraw-tab-lazy";

/**
 * The Bank: the overview (wallets, profit, send and gifts, latest activity),
 * the swap card and the items to withdraw, one page each
 * (config/bank-pages.ts). `PageHeader` has the tabs between them. The parts
 * live in ./exchange, ./swap and ./withdraw.
 */
export function ExchangeView({ tab }: { tab: BankTab }) {
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () => api.get<ExchangeOverview>("/api/commerce/exchange"),
		queryKey: ["commerce", "exchange"],
	});
	const metaQuery = useCommerceMeta();
	const meta = metaQuery.data;
	const { description, title } = BANK_PAGES[tab];

	const failed = error ?? metaQuery.error;
	if (failed && !(data && meta)) {
		return (
			<PageContainer>
				<PageHeader title={title} />
				<QueryError
					error={failed}
					onRetry={() => {
						refetch();
						metaQuery.refetch();
					}}
					title="Couldn't load your Bank"
				/>
			</PageContainer>
		);
	}
	if (isPending || !data || !meta) {
		return (
			<PageContainer>
				<PageHeader description={description} title={title} />
				<Skeleton className="mb-4 h-44 w-full rounded-xl" />
				<Skeleton className="h-64 w-full rounded-xl" />
			</PageContainer>
		);
	}
	return (
		<PageContainer>
			<PageHeader description={description} title={title} />
			{tab === "overview" ? <ExchangeDashboard /> : null}
			{tab === "exchange" ? <ExchangeTabLazy data={data} meta={meta} /> : null}
			{tab === "withdraw" ? <WithdrawTabLazy data={data} /> : null}
		</PageContainer>
	);
}
