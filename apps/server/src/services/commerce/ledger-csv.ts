// A ledger as one CSV file: the newest rows that match the filters, read page
// after page here, so the download does not depend on the page that asked for
// it (#1721). The routes are next to the lists: a player's own, any player's
// and the whole economy's for staff (routes/commerce/ledger-csv.ts).
import { LEDGER_GROUP_LABELS, type LedgerItem } from "@hype/contracts/ledger";
import type { CursorPage } from "@hype/contracts/pagination";

import { SITE_ORIGIN } from "../../lib/site";
import { csvCell } from "../legends/stats-board";
import { CommerceError } from "./errors";
import type { LedgerQuery } from "./ledger";

/** Rows per file. More than this: narrow the dates and download again. */
export const CSV_MAX_ROWS = 5000;
/** Rows read at once. */
const CSV_PAGE = 500;

const HEADER = [
	"Date (UTC)",
	"Group",
	"Description",
	"Currency",
	"Amount",
	"Balance after",
	"Reason",
	"Link",
];
/** Columns added when the rows name their player (the whole economy). */
const PLAYER_HEADER = ["Player", "Player ID", "Country"];

/** Credits are cents on the wire and dollars with two decimals in the file. */
export const csvAmount = (
	currency: LedgerItem["currency"],
	value: number
): string =>
	currency === "credits" ? (value / 100).toFixed(2) : String(value);

/** `origin` makes the links whole addresses ("https://titan.tf"). */
export function ledgerCsv(items: readonly LedgerItem[], origin = ""): string {
	const players = items.some((item) => item.player);
	const lines = items.map((item) =>
		[
			item.createdAt,
			...(players
				? [
						csvCell(item.player?.name),
						item.player?.id ?? "",
						csvCell(item.player?.country),
					]
				: []),
			csvCell(LEDGER_GROUP_LABELS[item.group]),
			csvCell(item.text),
			item.currency,
			csvAmount(item.currency, item.delta),
			csvAmount(item.currency, item.balanceAfter),
			csvCell(item.reason),
			item.href ? csvCell(`${origin}${item.href}`) : "",
		].join(",")
	);
	const header = players
		? [...HEADER.slice(0, 1), ...PLAYER_HEADER, ...HEADER.slice(1)]
		: HEADER;
	return `${[header.join(","), ...lines].join("\r\n")}\r\n`;
}

/** "titan-ledger-2026-12-01.csv", or with a name: "titan-ledger-hal-2026-12-01.csv". */
export function csvFileName(now: Date, name = ""): string {
	const slug = name
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.replaceAll(/^-+|-+$/g, "")
		.slice(0, 40);
	return `titan-ledger-${slug ? `${slug}-` : ""}${now.toISOString().slice(0, 10)}.csv`;
}

export interface LedgerCsvFile {
	name: string;
	text: string;
}

/** The file of what `read` lists for `query`; 404 when that is nothing. */
export async function ledgerCsvFile(
	read: (query: LedgerQuery) => Promise<CursorPage<LedgerItem>>,
	query: Omit<LedgerQuery, "cursor" | "limit">,
	{ name = "", signal }: { name?: string; signal?: AbortSignal } = {}
): Promise<LedgerCsvFile> {
	const rows: LedgerItem[] = [];
	let cursor: string | null = null;
	do {
		signal?.throwIfAborted();
		// biome-ignore lint/performance/noAwaitInLoops: pages follow each other through the cursor
		const page: CursorPage<LedgerItem> = await read({
			...query,
			...(cursor ? { cursor } : {}),
			limit: CSV_PAGE,
		});
		rows.push(...page.items);
		cursor = page.nextCursor;
	} while (cursor && rows.length < CSV_MAX_ROWS);
	if (rows.length === 0) {
		throw new CommerceError(
			404,
			"LEDGER_EMPTY",
			"There are no entries to download for these filters."
		);
	}
	const cut = cursor !== null || rows.length > CSV_MAX_ROWS;
	return {
		name: csvFileName(
			new Date(),
			cut ? `${name} newest ${CSV_MAX_ROWS}` : name
		),
		text: ledgerCsv(rows.slice(0, CSV_MAX_ROWS), SITE_ORIGIN),
	};
}
