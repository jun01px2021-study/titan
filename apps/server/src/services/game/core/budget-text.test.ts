// Staff wording of budget alerts (#1134): the server by name, the field in
// plain words, the numbers, what became of the event and the admin link.
import { describe, expect, test } from "bun:test";

import {
	budgetExceededText,
	budgetFieldLabel,
	budgetUnusualText,
	budgetWarningText,
	heldMessage,
	serverAdminHref,
	serverLabel,
} from "./budget-text";
import type { ObjectId } from "./types";

const ID = "6b1d93d7a78a10f67a3fe5df" as unknown as ObjectId;
const HK = {
	_id: ID,
	address: "20.239.95.250:27015",
	name: "titan.tf HK | x1000",
};

describe("budget alert text", () => {
	test("names the server, else its address, else its id", () => {
		expect(serverLabel(HK)).toBe("titan.tf HK | x1000");
		expect(serverLabel({ ...HK, name: "" })).toBe("20.239.95.250:27015");
		expect(serverLabel({ _id: ID, address: "", name: "" })).toBe(
			"Server 6b1d93d7a78a10f67a3fe5df"
		);
	});

	test("links to that server's admin page on the same site", () => {
		expect(serverAdminHref(ID)).toBe(
			"/admin/servers/game-api?server=6b1d93d7a78a10f67a3fe5df"
		);
	});

	test("says what went over in plain words, with the hour's numbers", () => {
		const message = budgetExceededText(
			HK,
			"p2pTransfersCents",
			{ eventAmount: 74_025, limit: 500_000, used: 474_025, window: "hour" },
			"held"
		);
		expect(message).toBe(
			"titan.tf HK | x1000, player-to-player transfers (bounties, coinflips and other duels, jackpots, player contract payouts): " +
				"$4,740.25 this hour, limit $5,000.00; an event of $740.25 would have taken it to $5,480.50. " +
				"That event is held, not lost, and applied automatically once the limit has room (given up after 24 hours). " +
				"The server keeps running."
		);
		for (const raw of ["p2pTransfersCents", "6b1d93d7a78a10f67a3fe5df"]) {
			expect(message).not.toContain(raw);
		}
	});

	test("an event larger than the whole limit, refused on the spot", () => {
		const message = budgetExceededText(
			HK,
			"p2pTransfersCents",
			{ eventAmount: 676_700, limit: 500_000, used: 0, window: "hour" },
			"refused"
		);
		expect(message).toContain(
			"one event of $6,767.00, more than the whole limit of $5,000.00."
		);
		expect(message).toContain(
			"refused on the spot: the player was told it did not go through and nothing moved"
		);
	});

	test("the rolling 24-hour window, counts and new accounts", () => {
		const message = budgetExceededText(
			HK,
			"newUsers",
			{ eventAmount: 1, limit: 1600, used: 1600, window: "day" },
			"account"
		);
		expect(message).toContain(
			"new player accounts created: 1,600 in the last 24 hours, rolling 24-hour limit 1,600"
		);
		expect(message).toContain("New players are turned away");
		expect(message).not.toContain("$");
	});

	test("unusual spending: the numbers, that nothing was stopped, and the link", () => {
		expect(
			budgetUnusualText(HK, "storeSpentCents", "hour", 850_000_000, 200_000_000)
		).toEqual({
			href: "/admin/servers/game-api?server=6b1d93d7a78a10f67a3fe5df",
			message:
				"titan.tf HK | x1000, credits players spent in the store: $8,500,000.00 this hour, more than a normal busy hour ($2,000,000.00). Nothing was stopped. If players did not do this themselves, suspend the server's token on its page.",
			title: "Unusual spending on titan.tf HK | x1000",
		});
	});

	test("unusual credits given out are not called spending (#1945)", () => {
		const { message, title } = budgetUnusualText(
			HK,
			"creditsOutCents",
			"hour",
			4_000_100,
			4_000_000
		);
		expect(title).toBe(
			"Unusual amount of credits given out on titan.tf HK | x1000"
		);
		expect(message).toContain(
			"$40,001.00 this hour, more than a normal busy hour ($40,000.00). Nothing was stopped."
		);
	});

	test("warning, held message and an unknown breach", () => {
		expect(budgetWarningText(HK, "xpOut", "hour", 8000, 10_000, 80)).toBe(
			"titan.tf HK | x1000, XP given to players: over 80% of the limit, 8,000 this hour of 10,000."
		);
		expect(heldMessage("creditsOutCents")).toContain(
			"limit for credits given to players"
		);
		expect(budgetFieldLabel("p2pTransfersCents")).toStartWith(
			"player-to-player transfers"
		);
		expect(budgetExceededText(HK, "xpOut", null, "held")).toContain(
			"XP given to players: the limit is reached."
		);
	});
});
