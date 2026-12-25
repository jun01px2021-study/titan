/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cleanAddress } from "@/lib/clean-addresses";
import { servedRoutes } from "@/lib/testing/app-routes";

const routes = servedRoutes();

const PLAYER = "5f0000000000000000000001";

/** Where an old address leads; a page serves it, in one step. */
function movedTo(address: string): string | null {
	const { pathname, search } = new URL(address, "https://titan.tf");
	const to = cleanAddress(pathname, search);
	if (to) {
		const next = new URL(to, "https://titan.tf");
		expect(cleanAddress(next.pathname, next.search)).toBeNull();
		expect(
			routes.some(({ pattern }) => pattern.test(next.pathname)),
			to
		).toBe(true);
	}
	return to;
}

describe("old account addresses (#1637)", () => {
	test.each([
		["/plus?tab=perks", "/plus/perks"],
		["/plus?tab=plan", "/plus/plan"],
		["/plus?tab=nope&ref=a", "/plus?ref=a"],
		["/bank?tab=trade&want=plus", "/bank/exchange?pay=keys&get=plus"],
		["/bank?tab=trade", "/bank/exchange?pay=refined&get=gems"],
		["/bank?tab=sell", "/bank/exchange?pay=gems&get=credits"],
		["/bank?tab=withdraw", "/bank/withdraw"],
		["/bank?tab=tf2", "/bank/exchange?pay=card&get=keys"],
		["/bank/trade", "/bank/exchange?pay=refined&get=gems"],
		["/bank/trade?want=plus", "/bank/exchange?pay=keys&get=plus"],
		["/bank/trade?want=credits", "/bank/exchange?pay=refined&get=credits"],
		["/bank/convert", "/bank/exchange?pay=gems&get=credits"],
		["/bank/convert?ref=a", "/bank/exchange?pay=gems&get=credits&ref=a"],
		["/bank/keys", "/bank/exchange?pay=card&get=keys"],
		["/bank?tab=exppacks", "/supply/stock"],
		["/bank?tab=overview", "/bank"],
		["/bank?tab=toString", "/bank"],
		[
			"/bank/history?view=items&from=2026-01-01",
			"/bank/history/items?from=2026-01-01",
		],
		["/bank/history?view=wallet&currency=gems", "/bank/history?currency=gems"],
		[
			`/admin/commerce/ledger/${PLAYER}?view=items`,
			`/admin/commerce/ledger/${PLAYER}/items`,
		],
		["/apply?position=moderator", "/apply/moderator"],
		[
			"/apply?position=card-designer&preview=1&view=eligible",
			"/apply/card-designer?preview=1&view=eligible",
		],
		["/apply?position=owner", "/apply"],
		["/support/report?type=bug&server=3", "/support/report/bug?server=3"],
		["/support/report?type=player", "/support/report/player"],
		["/support/report?type=nope", "/support/report"],
		[
			"/admin/trade-bot?tab=trades&view=reversed",
			"/admin/trade-bot/problem-trades?view=reversed",
		],
		[
			"/admin/trade-bot?tab=payments&pq=a",
			"/admin/trade-bot/received-items?pq=a",
		],
		["/admin/trade-bot?tab=donations", "/admin/trade-bot/donations"],
		["/admin/trade-bot?tab=payouts", "/admin/trade-bot/withdrawals"],
		["/admin/trade-bot?tab=nope&status=stuck", "/admin/trade-bot?status=stuck"],
		["/admin/supply?tab=rotation", "/admin/supply/rotation"],
		["/admin/supply?status=all&tab=orders", "/admin/supply/orders?status=all"],
		[
			"/admin/forum?view=replies&state=all&thread=1",
			"/admin/forum/replies?state=all&thread=1",
		],
		["/admin/forum?view=categories", "/admin/forum/categories"],
		[
			"/admin/servers/maps?tab=library&q=pl",
			"/admin/servers/maps/library?q=pl",
		],
		[
			"/admin/progression/player-bounties?tab=reported&page=2",
			"/admin/progression/player-bounties/reported?page=2",
		],
		[
			"/admin/progression/player-bounties?tab=pending",
			"/admin/progression/player-bounties",
		],
		[
			"/admin/support/tickets?queue=maps&status=all",
			"/admin/servers/maps?status=all",
		],
		[
			"/admin/support/tickets/maps?status=all",
			"/admin/servers/maps?status=all",
		],
		["/admin/support/tickets/maps?map=pl_upward", "/admin/servers/maps"],
	])("%s leads to %s", (from, to) => {
		expect(movedTo(from)).toBe(to);
	});

	test("a contracts tab that was a kind or a view", () => {
		expect(movedTo("/contracts?view=pool&q=airblast")).toBe(
			"/contracts/daily?q=airblast"
		);
		expect(movedTo("/contracts/daily?view=pool")).toBe("/contracts/daily");
		expect(movedTo("/contracts?kind=quest")).toBe("/contracts/daily");
		expect(movedTo("/contracts?kind=challenge&sort=ending")).toBe(
			"/contracts/campaign?sort=ending"
		);
	});

	test("filters and hints stay in the query", () => {
		for (const address of [
			"/plus",
			"/bank",
			"/bank?want=plus",
			"/bank/exchange?pay=keys&get=plus",
			"/bank/history?currency=gems&kind=market",
			"/apply/admin?preview=1&view=ineligible",
			"/apply/candidates?position=hero",
			"/contracts?kind=job,quest",
			"/contracts?sort=ending",
			"/contracts/daily?status=ready",
			"/contracts/side?sort=reward",
			"/support/report",
			"/admin/trade-bot?status=stuck",
			"/admin/trade-bot/problem-trades?view=reversed",
			"/admin/forum?author=a&state=removed",
			"/admin/support/tickets?group=bans&status=all",
			`/admin/commerce/ledger/${PLAYER}`,
			`/admin/commerce/ledger/${PLAYER}?currency=credits`,
		]) {
			expect(movedTo(address), address).toBeNull();
		}
	});
});
