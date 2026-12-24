// The CSV of a ledger, the pure part: columns, amounts, quoting, the file name
// and where it stops. The routes are in hub.routes.test.ts and
// economy.routes.test.ts.
import { describe, expect, test } from "bun:test";

import type { LedgerItem } from "@hype/contracts/ledger";

import {
	CSV_MAX_ROWS,
	csvAmount,
	csvFileName,
	ledgerCsv,
	ledgerCsvFile,
} from "./ledger-csv";

const row = (fields: Partial<LedgerItem> = {}): LedgerItem => ({
	balanceAfter: 1000,
	createdAt: "2026-12-01T10:00:00.000Z",
	currency: "credits",
	delta: 250,
	group: "market",
	href: null,
	id: "a",
	reason: "market.listing.buy",
	text: "Sold Skull Charm on the market",
	...fields,
});

describe("ledgerCsv", () => {
	test("writes a header and one line per entry, credits in dollars", () => {
		const csv = ledgerCsv([
			row({}),
			row({
				balanceAfter: 40,
				currency: "gems",
				delta: -10,
				group: "exchange",
				reason: "exchange.sell",
				text: "Converted gems to credits",
			}),
		]);
		expect(csv.split("\r\n")).toEqual([
			"Date (UTC),Group,Description,Currency,Amount,Balance after,Reason,Link",
			"2026-12-01T10:00:00.000Z,Market,Sold Skull Charm on the market,credits,2.50,10.00,market.listing.buy,",
			"2026-12-01T10:00:00.000Z,Exchange,Converted gems to credits,gems,-10,40,exchange.sell,",
			"",
		]);
	});

	test("XP rows and links to where an entry came from", () => {
		const csv = ledgerCsv(
			[
				row({
					balanceAfter: 2400,
					currency: "xp",
					delta: 150,
					group: "rewards",
					href: "/arcade/farm",
					reason: "farm.harvest",
					text: "Harvested a crop on Titan Farm",
				}),
			],
			"https://titan.tf"
		);
		expect(csv.split("\r\n")[1]).toBe(
			"2026-12-01T10:00:00.000Z,Rewards,Harvested a crop on Titan Farm,xp,150,2400,farm.harvest,https://titan.tf/arcade/farm"
		);
	});

	test("quotes commas and quotes, and defuses cells a spreadsheet would run", () => {
		const csv = ledgerCsv([
			row({ text: 'Trade with "Hal, the 9th"' }),
			row({ text: "Trade with =cmd|' /C calc'!A0" }),
			row({ text: "=1+1" }),
		]);
		expect(csv).toContain(',"Trade with ""Hal, the 9th""",');
		expect(csv).toContain(",Trade with =cmd|' /C calc'!A0,");
		expect(csv).toContain(",'=1+1,");
	});

	test("amounts and the file name", () => {
		expect(csvAmount("credits", -1234)).toBe("-12.34");
		expect(csvAmount("luckycoins", 7)).toBe("7");
		expect(csvAmount("xp", 1500)).toBe("1500");
		const at = new Date("2026-12-01T23:59:00Z");
		expect(csvFileName(at)).toBe("titan-ledger-2026-12-01.csv");
		expect(csvFileName(at, "Hal [9th]")).toBe(
			"titan-ledger-hal-9th-2026-12-01.csv"
		);
	});
});

describe("ledgerCsvFile", () => {
	test("reads every page through the cursor", async () => {
		const asked: (string | undefined)[] = [];
		const { name, text } = await ledgerCsvFile(
			({ cursor }) => {
				asked.push(cursor);
				return Promise.resolve({
					items: [row({ id: cursor ?? "first" })],
					nextCursor: asked.length < 3 ? `page-${asked.length}` : null,
				});
			},
			{},
			{ name: "Hal" }
		);
		expect(asked).toEqual([undefined, "page-1", "page-2"]);
		expect(text.split("\r\n")).toHaveLength(5);
		expect(name).toStartWith("titan-ledger-hal-2");
	});

	test("stops at the most a file holds, and its name says so", async () => {
		const { name, text } = await ledgerCsvFile(
			({ limit }) =>
				Promise.resolve({
					items: Array.from({ length: limit }, () => row()),
					nextCursor: "more",
				}),
			{},
			{ name: "Hal" }
		);
		expect(text.split("\r\n")).toHaveLength(CSV_MAX_ROWS + 2);
		expect(name).toStartWith(`titan-ledger-hal-newest-${CSV_MAX_ROWS}-`);
	});

	test("nothing to download is an answer, not an empty file", async () => {
		const empty = ledgerCsvFile(
			() => Promise.resolve({ items: [], nextCursor: null }),
			{}
		);
		await expect(empty).rejects.toMatchObject({
			code: "LEDGER_EMPTY",
			status: 404,
		});
	});
});
