// The player docs of the exchange dashboard, Send, metal orders and referrals
// quote server rules. This keeps the numbers in step with the constants (the
// other pages are pinned by docs-parity.test.ts). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { METAL_ORDER_MAX_REFINED } from "@hype/contracts/exchange-hub";
import { LEDGER_GROUP_LABELS, LEDGER_GROUPS } from "@hype/contracts/ledger";
import { REFERRAL_CLAIM_DAYS_DEFAULT } from "@hype/contracts/referral-claim";
import { REFERRAL_REWARD_GEMS } from "@hype/db";

import { WALLET_SERIES_DAYS } from "./services/commerce/ledger";
import { CSV_MAX_ROWS } from "./services/commerce/ledger-csv";
import {
	METAL_CREDIT_PACKAGES,
	METAL_ORDER_TTL_HOURS,
} from "./services/commerce/metal-orders";
import {
	REFERRAL_MAX_PAID_PER_30_DAYS,
	REFERRAL_MAX_PAID_TOTAL,
	REFERRAL_MIN_LEVEL,
	REFERRAL_MIN_PLAY_SECONDS,
	REFERRAL_QUALIFY_DAYS,
} from "./services/core/referral-rules";

const DOCS = join(import.meta.dir, "../../fumadocs/content/docs");
const doc = (path: string) => readFileSync(join(DOCS, path), "utf8");
const n = (value: number) => value.toLocaleString("en-US");
const EM_DASH = "—";

describe("economy/referrals.mdx", () => {
	const page = doc("economy/referrals.mdx");

	test("quotes the reward, the bar, the window and the caps", () => {
		expect(page).toContain(`**${n(REFERRAL_REWARD_GEMS)} gems**`);
		expect(page).toContain(
			`**level ${REFERRAL_MIN_LEVEL}** and **${REFERRAL_MIN_PLAY_SECONDS / 3600} hours** of play`
		);
		expect(page).toContain(
			`**Level ${REFERRAL_MIN_LEVEL}** and **${REFERRAL_MIN_PLAY_SECONDS / 3600} hours** of play`
		);
		expect(page).toContain(
			`**${REFERRAL_CLAIM_DAYS_DEFAULT} days** after their first game`
		);
		expect(page).toContain(
			`**${REFERRAL_QUALIFY_DAYS} days** from the day they said`
		);
		expect(page).toContain(
			`At most **${REFERRAL_MAX_PAID_PER_30_DAYS}** paid referrals in any 30 days`
		);
		expect(page).toContain(
			`At most **${REFERRAL_MAX_PAID_TOTAL}** paid referrals per account`
		);
	});

	test("is listed in the economy section", () => {
		const meta = JSON.parse(doc("economy/meta.json")) as { pages: string[] };
		expect(meta.pages).toContain("referrals");
	});
});

describe("economy/gems.mdx", () => {
	const page = doc("economy/gems.mdx");

	test("metal orders: the limits and the credit packs", () => {
		expect(page).toContain(
			`up to **${METAL_ORDER_MAX_REFINED} Refined** per order`
		);
		expect(page).toContain(`after **${METAL_ORDER_TTL_HOURS} hours**`);
		for (const pack of METAL_CREDIT_PACKAGES) {
			expect(page).toContain(
				`| ${pack.refined} Refined | $${n(pack.creditsCents / 100)} credits |`
			);
		}
	});

	test("wallets, history and profit", () => {
		expect(page).toContain(`last **${WALLET_SERIES_DAYS} days**`);
		expect(page).toContain(`newest **${n(CSV_MAX_ROWS)}** entries`);
		expect(page).toContain(
			LEDGER_GROUPS.map((g) => LEDGER_GROUP_LABELS[g]).join(", ")
		);
		expect(page).toContain("it is not shown on your profile");
	});
});

describe("the pages of this slice use no em dash", () => {
	for (const path of [
		"economy/gems.mdx",
		"economy/gifts.mdx",
		"economy/referrals.mdx",
	]) {
		test(path, () => {
			expect(doc(path)).not.toContain(EM_DASH);
		});
	}
});
