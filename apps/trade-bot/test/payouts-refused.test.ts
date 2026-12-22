// Offers that pay no withdrawal: they are reported, cancelled until Steam shows
// them closed, never taken for a withdrawal, and never followed by a second one.
import { describe, expect, test } from "bun:test";

import { BackendError } from "../src/backend";
import { PayoutSender } from "../src/payouts";
import { OfferState } from "../src/validator";
import { FakePayoutBackend, FakePayoutSteam } from "./fake-payouts";
import { captureLogger, metals, OTHER, PARTNER } from "./fixtures";

const REFUSED = new BackendError(409, "PAYOUT_NOT_SENDING", "no");
const DOWN = new BackendError(503, "UNAVAILABLE", "down");

function setup() {
	const backend = new FakePayoutBackend();
	const steam = new FakePayoutSteam();
	const { logger } = captureLogger();
	const alerts: string[] = [];
	let now = Date.now();
	backend.now = () => now;
	steam.now = () => now;
	const start = (enabled = true) =>
		new PayoutSender({
			alert: (event) => alerts.push(event),
			backend,
			enabled,
			logger,
			now: () => now,
			retryBaseMs: 1,
			sleep: () => Promise.resolve(),
			steam,
		});
	/** An offer from an earlier try, with the text of `message`. */
	const earlier = (message: string, state: number, partner = PARTNER) => {
		const offer = {
			createdAt: Date.now() - 60_000,
			id: "8000000001",
			itemsToGive: metals(3),
			itemsToReceive: 0,
			message,
			partner,
			state,
		};
		steam.offers.set(offer.id, offer);
		return offer;
	};
	const advance = (ms: number) => {
		now += ms;
	};
	return { advance, alerts, backend, earlier, sender: start(), start, steam };
}

const onlyOffer = (steam: FakePayoutSteam) => {
	const [offer] = steam.offers.values();
	if (!offer) {
		throw new Error("nothing was sent");
	}
	return offer;
};

describe("an offer the backend refuses", () => {
	test("is reported, cancelled and no withdrawal any more", async () => {
		const { alerts, backend, sender, steam } = setup();
		const row = backend.add();
		backend.sentRefusal = REFUSED;
		await sender.tick();
		const offer = onlyOffer(steam);
		expect(offer.state).toBe(OfferState.Canceled);
		expect(row).toMatchObject({
			offerIds: [offer.id],
			reason: "OFFER_REFUSED",
			state: "review",
		});
		expect(alerts).toContain("payout.refused");
		expect(alerts).not.toContain("payout.needs_confirmation");
		expect(await sender.owns(offer.id)).toBe(false);
		expect(await sender.cancelling(offer.id)).toBe(true);
	});

	test("a cancel that fails is tried again until Steam shows it closed", async () => {
		const { backend, sender, steam } = setup();
		backend.add();
		backend.sentRefusal = REFUSED;
		steam.cancelError = new Error("Steam said no");
		await sender.tick();
		const offer = onlyOffer(steam);
		expect(offer.state).toBe(OfferState.CreatedNeedsConfirmation);
		expect(await sender.owns(offer.id)).toBe(false);
		await sender.tick();
		expect(steam.cancels).toBe(2);
		steam.cancelError = null;
		await sender.tick();
		expect(offer.state).toBe(OfferState.Canceled);
		await sender.tick();
		await sender.tick();
		expect(steam.cancels).toBe(3);
		expect(steam.sends).toBe(1);
	});

	test("the next start goes on with it, also with sending switched off", async () => {
		const { backend, sender, start, steam } = setup();
		backend.add();
		backend.sentRefusal = REFUSED;
		steam.cancelError = new Error("Steam said no");
		await sender.tick();
		steam.cancelError = null;
		const offer = onlyOffer(steam);
		const next = start(false);
		expect(await next.owns(offer.id)).toBe(false);
		expect(await next.cancelling(offer.id)).toBe(true);
		await next.tick();
		expect(offer.state).toBe(OfferState.Canceled);
	});

	test("accepted before it could be cancelled: staff are told, once", async () => {
		const { alerts, backend, sender, steam } = setup();
		const row = backend.add();
		backend.sentRefusal = REFUSED;
		steam.cancelError = new Error("Steam said no");
		await sender.tick();
		onlyOffer(steam).state = OfferState.Accepted;
		await sender.tick();
		await sender.tick();
		expect(alerts.filter((a) => a === "payout.leftover_accepted")).toHaveLength(
			1
		);
		expect(row.state).toBe("review");
	});

	test("the report waits for the backend, the cancel does not", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		backend.sentRefusal = REFUSED;
		const release = backend.releasePayout.bind(backend);
		backend.releasePayout = () => Promise.reject(DOWN);
		await sender.tick();
		expect(onlyOffer(steam).state).toBe(OfferState.Canceled);
		expect(row.offerIds).toEqual([]);
		backend.releasePayout = release;
		await sender.tick();
		expect(row).toMatchObject({
			offerIds: [onlyOffer(steam).id],
			state: "review",
		});
	});

	test("a withdrawal staff closed meanwhile keeps its state and gets the offer id", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		backend.payoutSent = () => {
			row.state = "returned";
			return Promise.reject(REFUSED);
		};
		await sender.tick();
		expect(row).toMatchObject({
			offerIds: [onlyOffer(steam).id],
			state: "returned",
		});
	});
});

describe("an offer the backend does not answer for", () => {
	/** One withdrawal sent, while the backend takes no offer ids. */
	const unanswered = async () => {
		const all = setup();
		const row = all.backend.add();
		const payoutSent = all.backend.payoutSent.bind(all.backend);
		all.backend.payoutSent = () => Promise.reject(DOWN);
		await all.sender.tick();
		const answer = () => {
			all.backend.payoutSent = payoutSent;
		};
		return { ...all, answer, offer: onlyOffer(all.steam), row };
	};

	test("taken back by staff meanwhile: cancelled, and its id is on the order", async () => {
		const { advance, alerts, answer, backend, offer, row, sender, steam } =
			await unanswered();
		const next = backend.add();
		advance(11 * 60_000);
		row.state = "review";
		row.reason = "STAFF";
		await sender.tick();
		// Still no answer: nothing new is sent next to it.
		expect(next.state).toBe("approved");
		expect(steam.sends).toBe(1);
		answer();
		await sender.tick();
		expect(offer.state).toBe(OfferState.Canceled);
		expect(row).toMatchObject({
			offerIds: [offer.id],
			reason: "STAFF",
			state: "review",
			tradeOfferId: null,
		});
		expect(alerts).toEqual(["payout.refused", "payout.needs_confirmation"]);
		expect(next.state).toBe("sent"); // the one staff have to confirm
		expect(await sender.owns(offer.id)).toBe(false);
		expect(await sender.cancelling(offer.id)).toBe(true);
	});

	test("not in Steam's list for over ten minutes: recorded by its id, never unclear", async () => {
		const { advance, alerts, answer, backend, offer, row, sender, steam } =
			await unanswered();
		steam.findSent = () => Promise.resolve([]);
		advance(11 * 60_000);
		await sender.tick();
		expect(row.state).toBe("sending");
		answer();
		await sender.tick();
		expect(row).toMatchObject({ state: "sent", tradeOfferId: offer.id });
		expect(backend.calls).not.toContain("release:SEND_UNCLEAR");
		expect(alerts).toEqual(["payout.needs_confirmation"]);
		expect(steam.sends).toBe(1);
	});

	test("only the answer was lost: followed as recorded, staff are told once", async () => {
		const { alerts, backend, sender, steam } = setup();
		const row = backend.add();
		const payoutSent = backend.payoutSent.bind(backend);
		backend.payoutSent = async (input) => {
			await payoutSent(input);
			throw DOWN;
		};
		await sender.tick();
		await sender.tick();
		onlyOffer(steam).state = OfferState.Declined;
		await sender.tick();
		await sender.tick();
		expect(row).toMatchObject({ reason: "DECLINED", state: "returned" });
		expect(alerts).toEqual(["payout.needs_confirmation"]);
	});
});

describe("an earlier offer for the same withdrawal", () => {
	test("blocks a new one, whatever became of it", async () => {
		for (const [state, after] of [
			[OfferState.Active, OfferState.Canceled],
			[OfferState.Accepted, OfferState.Accepted],
			[OfferState.Declined, OfferState.Declined],
		] as const) {
			const { backend, earlier, sender, steam } = setup();
			const row = backend.add();
			const offer = earlier(row.message, state);
			// biome-ignore lint/performance/noAwaitInLoops: one case after the other
			await sender.tick();
			expect(steam.sends).toBe(0);
			expect(offer.state).toBe(after);
			expect(row).toMatchObject({
				offerIds: [offer.id],
				reason: "OFFER_EXISTS",
				state: "review",
			});
		}
	});

	test("comes before a trade hold: no gems back while an offer may be out", async () => {
		const { backend, earlier, sender, steam } = setup();
		steam.escrow = { me: 0, them: 15 };
		const row = backend.add();
		earlier(row.message, OfferState.Accepted);
		await sender.tick();
		expect(row).toMatchObject({ reason: "OFFER_EXISTS", state: "review" });
	});

	test("to somebody else is cancelled, but not taken for the bot's own", async () => {
		const { backend, earlier, sender } = setup();
		const row = backend.add();
		const offer = earlier(row.message, OfferState.Active, OTHER);
		await sender.tick();
		expect(offer.state).toBe(OfferState.Canceled);
		expect(await sender.cancelling(offer.id)).toBe(false);
	});

	test("cannot be looked up: nothing is sent", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		steam.findSent = () => Promise.reject(new Error("Steam is down"));
		await sender.tick();
		expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
		expect(steam.sends).toBe(0);
	});
});

describe("the server's switch", () => {
	test("goes off after the claim: nothing is sent", async () => {
		const { backend, sender, steam } = setup();
		backend.readyStates.clear();
		const row = backend.add();
		await sender.tick();
		expect(row).toMatchObject({ reason: "NOT_PREPARED", state: "review" });
		expect(steam.sends).toBe(0);
	});

	test("no answer counts as off", async () => {
		const { backend, sender, steam } = setup();
		const row = backend.add();
		backend.payoutReady = () => Promise.reject(DOWN);
		await sender.tick();
		expect(row.state).toBe("review");
		expect(steam.sends).toBe(0);
	});
});
