// The CSV file of a ledger, as every ledger route answers it: the player's own
// (./hub.ts), any player's (../admin/ledger.ts) and the whole economy's
// (../admin/economy.ts).
import type { Context } from "hono";
import { z } from "zod";

import type { AppEnv } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { ledgerCsvFile } from "../../services/commerce/ledger-csv";
import { ledgerQuerySchema } from "./ledger-schemas";

/** GET …/ledger/csv?currency&kind&from&to */
export const ledgerCsvQuerySchema = ledgerQuerySchema.omit({
	cursor: true,
	limit: true,
});

type LedgerCsvQuery = z.output<typeof ledgerCsvQuerySchema>;

/** What the API reference says about such a route. */
export const describeLedgerCsv = (summary: string, tags?: string[]) =>
	describe({
		contentType: "text/csv",
		description:
			'Sent as a file download (Content-Disposition: attachment, never cached), newest row first, up to 5,000 rows. A file that stops there has "newest-5000" in its name.',
		errors: [
			{ code: "INVALID_RANGE", status: 400 },
			{ code: "LEDGER_EMPTY", status: 404 },
		],
		response: z.string(),
		summary,
		...(tags ? { tags } : {}),
	});

/** Answers with the file of what `read` lists; `name` goes into its name. */
export async function sendLedgerCsv(
	c: Context<AppEnv>,
	query: LedgerCsvQuery,
	read: Parameters<typeof ledgerCsvFile>[0],
	name?: string
): Promise<Response> {
	const file = await ledgerCsvFile(read, query, {
		name,
		signal: c.req.raw.signal,
	});
	return c.body(file.text, 200, {
		"Cache-Control": "no-store",
		"Content-Disposition": `attachment; filename="${file.name}"`,
		"Content-Type": "text/csv; charset=utf-8",
		"X-Content-Type-Options": "nosniff",
	});
}
