// What the bot asks besides the items: Steam about the player's own gem
// payments right before the offer, and the server while the offer waits.
import { describe, expect, test } from "bun:test";

import { BackendError } from "../src/backend";
import type { PayoutSenderOptions } from "../src/payout-checks";
import { PayoutSender } from "../src/payouts";
import { OfferState, TradeStatus } from "../src/validator";
import { FakePayoutBackend, FakePayoutSteam } from "./fake-payouts";
import { captureLogger } from "./fixtures";

const DOWN = new BackendError(503, "UNAVAILABLE", "down");

function setup(
	verify?: PayoutSenderOptions["verify"],
	backend = new FakePayoutBackend()
) {
	const steam = new FakePayoutSteam();
	const alerts: string[] = [];
	const sender = new PayoutSender({
		alert: (event) => alerts.push(event),
		backend,
		enabled: true,
		logger: captureLogger().logger,
		retryBaseMs: 1,
		sleep: () => Promise.resolve(),
		steam,
		...(verify ? { verify } : {}),
	});
	return { alerts, backend, row: backend.add(), sender, steam };
}

describe("an offer that waits for the player", () => {
	/** Sent, and confirmed by staff. */
	const waiting = async () => {
		const all = setup();
		await all.sender.tick();
		const [offer] = all.steam.offers.values();
		if (!offer) {
			throw new Error("nothing was sent");
		}
		offer.state = OfferState.Active;
		return { ...all, offer };
	};

	test("is taken back when the server says no, and the gems go back", async () => {
		const { backend, offer, row, sender, steam } = await waiting();
		await sender.tick();
		expect(offer.state).toBe(OfferState.Active);
		expect(row.active).toBe(true);

		backend.refuseSent = true;
		await sender.tick();
		expect(offer.state).toBe(OfferState.Canceled);
		await sender.tick();
		expect(row.state).toBe("returned");
		expect(steam.cancels).toBe(1);
	});

	test("is taken back before staff confirmed it, too", async () => {
		const { backend, offer, row, sender, steam } = await waiting();
		offer.state = OfferState.CreatedNeedsConfirmation;
		backend.refuseSent = true;
		await sender.tick();
		expect(offer.state).toBe(OfferState.Canceled);
		await sender.tick();
		expect(row.state).toBe("returned");
		expect(steam.cancels).toBe(1);
	});

	test("the player is not told about an offer that is taken back at once", async () => {
		const { backend, row, sender } = await waiting();
		backend.refuseSent = true;
		await sender.tick();
		expect(row.active).toBe(false);
	});

	test("stays when the server gives no answer", async () => {
		const { backend, offer, row, sender, steam } = await waiting();
		backend.payoutRefused = () => Promise.reject(DOWN);
		await sender.tick();
		expect(offer.state).toBe(OfferState.Active);
		expect(steam.cancels).toBe(0);
		expect(row).toMatchObject({ active: true, state: "sent" });
	});

	test("one the player accepted meanwhile is paid, not asked about", async () => {
		const { backend, offer, row, sender, steam } = await waiting();
		backend.refuseSent = true;
		offer.state = OfferState.Accepted;
		await sender.tick();
		expect(row.state).toBe("done");
		expect(steam.cancels).toBe(0);
		expect(backend.calls).not.toContain("refused");
	});
});

describe("the player's own gem payments, right before the offer", () => {
	/** One payment, and what Steam and the server say about it. */
	const paying = (answer: { reversed: boolean; status: number | null }) => {
		const asked: (string | undefined)[] = [];
		const backend = new FakePayoutBackend();
		const all = setup(
			{
				backend: {
					paymentsToVerify: (orderId) => {
						asked.push(orderId);
						return Promise.resolve([
							{
								orderId: "key-order",
								receivedAt: new Date().toISOString(),
								tradeOfferId: "6000000001",
							},
						]);
					},
					verifyPayment: () => {
						if (answer.reversed) {
							// The gems are gone, so the server's next answer is no.
							backend.readyStates.clear();
						}
						return Promise.resolve({ reversed: answer.reversed });
					},
				},
				steam: {
					getExchange: () =>
						answer.status === null
							? Promise.reject(new Error("Steam is down"))
							: Promise.resolve({
									received: [],
									status: answer.status,
									tradeId: "88",
								}),
					getOffer: () => Promise.reject(new Error("not needed")),
				},
			},
			backend
		);
		return { ...all, asked };
	};

	test("still paid: the offer is made", async () => {
		const { asked, row, sender, steam } = paying({
			reversed: false,
			status: TradeStatus.Complete,
		});
		await sender.tick();
		expect(asked).toEqual([row.orderId]);
		expect(row.state).toBe("sent");
		expect(steam.sends).toBe(1);
	});

	test("taken back: the server hears it first, and nothing is sent", async () => {
		const { alerts, row, sender, steam } = paying({
			reversed: true,
			status: TradeStatus.Complete,
		});
		await sender.tick();
		expect(alerts).toContain("payment.reversed");
		expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
		expect(steam.sends).toBe(0);
	});

	test("the server refuses the list: nothing is sent", async () => {
		const refused = new BackendError(409, "TOO_MANY_PAYMENTS", "too many");
		const { backend, row, sender, steam } = setup({
			backend: {
				paymentsToVerify: () => Promise.reject(refused),
				verifyPayment: () => Promise.reject(new Error("not needed")),
			},
			steam: {
				getExchange: () => Promise.reject(new Error("not needed")),
				getOffer: () => Promise.reject(new Error("not needed")),
			},
		});
		await sender.tick();
		expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
		expect(backend.calls).not.toContain("ready");
		expect(steam.sends).toBe(0);
	});

	test("no answer from Steam: nothing is sent", async () => {
		const { backend, row, sender, steam } = paying({
			reversed: false,
			status: null,
		});
		await sender.tick();
		expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
		expect(backend.calls).not.toContain("ready");
		expect(steam.sends).toBe(0);
	});
});
