"use client";

import {
	ITEM_LEDGER_GROUPS,
	type ItemLedgerRow,
	isItemLedgerGroup,
} from "@hype/contracts/item-ledger";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { DownloadIcon } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { LoadMore, useCursorList } from "@/components/market/use-cursor-list";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { saveBlob } from "@/lib/file-downloads";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";

import { toastError } from "../use-api-error";
import { CSV_MAX_ROWS, CSV_PAGE_SIZE, csvFileName, ledgerCsv } from "./csv";
import { sampleLedger } from "./exchange-sample";
import {
	HistoryFilterForm,
	type HistoryFilters,
	type HistoryParams,
	queryOf,
	readFilters,
} from "./history-filters";
import { ITEM_LEDGER_SAMPLE, ItemLedgerRows } from "./item-ledger-rows";
import { LedgerChartPanel } from "./ledger-chart";
import { LedgerRows } from "./ledger-rows";
import type { CursorPage, LedgerCurrency, LedgerItem } from "./types";

export type { HistoryParams } from "./history-filters";

/** Whose ledger a page shows. */
export interface LedgerScope {
	/** List endpoint; the chart is `${api}/chart`. */
	api: string;
	/** Name put in the CSV file name (staff downloads of a player). */
	csvName?: string;
	/** Text under the list when nothing has happened yet. */
	empty: string;
	/**
	 * Text under the item rows when no item has moved yet. Absent: the scope
	 * has no item ledger (the whole economy's), so there is no Items tab.
	 */
	emptyItems?: string;
	/** The page itself: the filters are written into its URL. */
	page: string;
}

/** A screen of history rows. */
const SAMPLE_ROWS = sampleLedger(10);

/**
 * Every filtered row, newest first, up to the cap (CSV download). `onRows`
 * hears how many came so far; the list never says how many there are.
 */
async function collectRows(
	path: string,
	filters: HistoryFilters,
	signal: AbortSignal,
	onRows: (count: number) => void
) {
	const rows: LedgerItem[] = [];
	let cursor: string | null = null;
	do {
		// biome-ignore lint/performance/noAwaitInLoops: pages follow each other through the cursor
		const page: CursorPage<LedgerItem> = await api.get<CursorPage<LedgerItem>>(
			path,
			{
				...queryOf(filters),
				cursor: cursor ?? undefined,
				limit: CSV_PAGE_SIZE,
			},
			{ signal }
		);
		signal.throwIfAborted();
		rows.push(...page.items);
		onRows(Math.min(rows.length, CSV_MAX_ROWS));
		cursor = page.nextCursor;
	} while (cursor && rows.length < CSV_MAX_ROWS);
	return { capped: Boolean(cursor), rows: rows.slice(0, CSV_MAX_ROWS) };
}

/** Which rows a ledger page shows: currencies, or items (`?view=items`). */
type LedgerView = "wallet" | "items";

function NoRows({ filtered, empty }: { filtered: boolean; empty: string }) {
	const hint = filtered ? "Widen the dates or clear the filters." : empty;
	return (
		<Empty className="bg-card">
			<EmptyHeader>
				<EmptyTitle>
					{filtered ? "No entries match these filters" : "No entries yet"}
				</EmptyTitle>
				<EmptyDescription>{hint}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

/** The currency rows and the balance chart. */
function WalletRows({
	chartCurrency,
	filters,
	filtered,
	invalidRange,
	onChartCurrency,
	scope,
}: {
	chartCurrency: LedgerCurrency;
	filters: HistoryFilters;
	filtered: boolean;
	invalidRange: boolean;
	onChartCurrency: (currency: LedgerCurrency) => void;
	scope: LedgerScope;
}) {
	const { loaded, pending, query } = useCursorList<LedgerItem>({
		params: { ...queryOf(filters), limit: 50 },
		path: scope.api,
		queryKey: ["commerce", "ledger", "history", scope.api, filters],
	});
	return (
		<>
			{invalidRange ? null : (
				<LedgerChartPanel
					currency={chartCurrency}
					from={filters.from || undefined}
					onCurrencyChange={onChartCurrency}
					path={`${scope.api}/chart`}
					to={filters.to || undefined}
				/>
			)}
			<QueryView
				data={loaded}
				empty={<NoRows empty={scope.empty} filtered={filtered} />}
				error={query.error}
				errorTitle="Couldn't load the ledger"
				isEmpty={(rows) => rows.length === 0}
				label="Loading the ledger"
				loading={pending}
				onRetry={() => query.refetch()}
				sample={SAMPLE_ROWS}
			>
				{(rows) => (
					<div className="space-y-3">
						<LedgerRows items={rows} />
						<LoadMore query={query} />
					</div>
				)}
			</QueryView>
		</>
	);
}

/** Every item that came in, left or was listed, from the item history. */
function ItemRows({
	ledgerApi,
	empty,
	filters,
	filtered,
}: {
	empty: string;
	ledgerApi: string;
	filters: HistoryFilters;
	filtered: boolean;
}) {
	const params = {
		from: filters.from || undefined,
		kind: isItemLedgerGroup(filters.kind) ? filters.kind : undefined,
		limit: 50,
		to: filters.to || undefined,
	};
	const { loaded, pending, query } = useCursorList<ItemLedgerRow>({
		params,
		path: `${ledgerApi}/items`,
		queryKey: ["commerce", "ledger", "items", ledgerApi, params],
	});
	return (
		<QueryView
			data={loaded}
			empty={<NoRows empty={empty} filtered={filtered} />}
			error={query.error}
			errorTitle="Couldn't load the item ledger"
			isEmpty={(rows) => rows.length === 0}
			label="Loading the item ledger"
			loading={pending}
			onRetry={() => query.refetch()}
			sample={ITEM_LEDGER_SAMPLE}
		>
			{(rows) => (
				<div className="space-y-3">
					<ItemLedgerRows items={rows} />
					<LoadMore query={query} />
				</div>
			)}
		</QueryView>
	);
}

/**
 * One player's ledger (XP, every wallet, and items) with filters, a balance
 * chart and CSV: /bank/history for the player,
 * /admin/commerce/ledger/[userId] for staff. `?view=items` shows the items.
 */
export function HistoryView({
	actions,
	className,
	description,
	initial,
	notice,
	scope,
	title,
}: {
	/** Header buttons after "Download CSV". */
	actions?: ReactNode;
	className?: string;
	description: ReactNode;
	initial: HistoryParams;
	/** Shown under the header, above the filters (staff: the balance check). */
	notice?: ReactNode;
	scope: LedgerScope;
	title: ReactNode;
}) {
	const router = useRouter();
	const itemsEmpty = scope.emptyItems;
	const [view, setView] = useState<LedgerView>(() =>
		itemsEmpty !== undefined && initial.view === "items" ? "items" : "wallet"
	);
	const [filters, setFilters] = useState<HistoryFilters>(() => {
		const read = readFilters(initial);
		return view === "items"
			? {
					...read,
					currency: "" as const,
					kind: isItemLedgerGroup(read.kind) ? read.kind : "",
				}
			: read;
	});
	const [chartCurrency, setChartCurrency] = useState<LedgerCurrency>(
		() => filters.currency || "credits"
	);
	// Rows read for the CSV so far; null while none is being made.
	const [rowsRead, setRowsRead] = useState<number | null>(null);
	const csvStop = useRef<AbortController | null>(null);

	const show = (nextView: LedgerView, next: HistoryFilters) => {
		setView(nextView);
		setFilters(next);
		const params = new URLSearchParams();
		if (nextView === "items") {
			params.set("view", "items");
		}
		for (const [key, value] of Object.entries(queryOf(next))) {
			if (value) {
				params.set(key, value);
			}
		}
		const qs = params.toString();
		router.replace(`${scope.page}${qs ? `?${qs}` : ""}` as Route, {
			scroll: false,
		});
	};
	const update = (patch: Partial<HistoryFilters>) => {
		if (patch.currency) {
			setChartCurrency(patch.currency);
		}
		show(view, { ...filters, ...patch });
	};
	const switchView = (nextView: LedgerView) => {
		if (nextView === view) {
			return;
		}
		// The dates carry over; a currency or a kind the other rows lack does not.
		const kind =
			nextView === "wallet" || isItemLedgerGroup(filters.kind)
				? filters.kind
				: "";
		show(nextView, { ...filters, currency: "", kind });
	};
	const filtered = Boolean(
		(view === "wallet" && filters.currency) ||
			filters.kind ||
			filters.from ||
			filters.to
	);
	const invalidRange = Boolean(
		filters.from && filters.to && filters.from > filters.to
	);

	const exportCsv = async () => {
		if (csvStop.current) {
			return;
		}
		const stop = new AbortController();
		csvStop.current = stop;
		setRowsRead(0);
		try {
			const { capped, rows } = await collectRows(
				scope.api,
				filters,
				stop.signal,
				setRowsRead
			);
			if (rows.length === 0) {
				toast.info("There are no rows to download for these filters.");
				return;
			}
			saveBlob(
				new Blob([ledgerCsv(rows, window.location.origin)], {
					type: "text/csv;charset=utf-8",
				}),
				csvFileName(new Date(), scope.csvName)
			);
			toast.success(
				capped
					? `Downloaded the newest ${formatNumber(rows.length)} rows. Narrow the dates to get older ones.`
					: `Downloaded ${formatNumber(rows.length)} rows.`
			);
		} catch (error) {
			if (stop.signal.aborted) {
				toast.info("Cancelled the download.");
			} else {
				toastError(error, "Couldn't build the file. Try again.");
			}
		} finally {
			csvStop.current = null;
			setRowsRead(null);
		}
	};

	return (
		<PageContainer className={className}>
			<PageHeader
				actions={
					<>
						{view === "wallet" ? (
							<>
								<Button
									disabled={rowsRead !== null || invalidRange}
									onClick={exportCsv}
									variant="outline"
								>
									<DownloadIcon />
									{rowsRead === null
										? "Download CSV"
										: `Read ${formatNumber(rowsRead)} rows`}
								</Button>
								{rowsRead === null ? null : (
									<Button
										aria-label="Cancel the CSV download"
										onClick={() => csvStop.current?.abort()}
										variant="ghost"
									>
										Cancel
									</Button>
								)}
							</>
						) : null}
						{actions}
					</>
				}
				description={description}
				title={title}
			/>
			{notice}
			{itemsEmpty === undefined ? null : (
				<Tabs
					className="mb-4"
					onValueChange={(value) => switchView(value as LedgerView)}
					value={view}
				>
					<TabsList aria-label="Show">
						<TabsTrigger value="wallet">Currencies</TabsTrigger>
						<TabsTrigger value="items">Items</TabsTrigger>
					</TabsList>
				</Tabs>
			)}
			<HistoryFilterForm
				currencies={view === "wallet"}
				filters={filters}
				invalidRange={invalidRange}
				kinds={view === "items" ? ITEM_LEDGER_GROUPS : undefined}
				onChange={update}
			/>
			{view === "items" && itemsEmpty !== undefined ? (
				<ItemRows
					empty={itemsEmpty}
					filtered={filtered}
					filters={filters}
					ledgerApi={scope.api}
				/>
			) : (
				<WalletRows
					chartCurrency={chartCurrency}
					filtered={filtered}
					filters={filters}
					invalidRange={invalidRange}
					onChartCurrency={setChartCurrency}
					scope={scope}
				/>
			)}
		</PageContainer>
	);
}
