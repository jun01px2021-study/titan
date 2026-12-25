import { describe, expect, test } from "bun:test";
import type { MyVouchers } from "@hype/contracts/vouchers";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	AppRouterContext,
	type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import { renderToStaticMarkup } from "react-dom/server";

import { messagesOf } from "@/i18n/catalogues";
import { MoreMessages } from "@/i18n/provider";
import { formatDate } from "@/lib/format";

import { BirthdayVoucher } from "./birthday-voucher";
import { type GiftVoucher, newestGift } from "./birthday-voucher-gift";

const EXPIRES = "2026-07-15T12:00:00.000Z";

const voucher = (fields: Partial<GiftVoucher> = {}): GiftVoucher => ({
	count: 1,
	expiresAt: EXPIRES,
	gift: true,
	id: "65f000000000000000000002",
	items: [],
	kind: "fixed",
	name: "Birthday gift 2026",
	value: 100,
	...fields,
});

const render = (
	initial: MyVouchers | undefined,
	language: "de" | "en" | "pl" = "en"
) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<AppRouterContext.Provider value={{} as AppRouterInstance}>
				<MoreMessages messages={messagesOf(language, "birthday")}>
					<BirthdayVoucher initial={initial} />
				</MoreMessages>
			</AppRouterContext.Provider>
		</QueryClientProvider>
	);

describe("BirthdayVoucher", () => {
	test("says what it takes off and until when, with one button", () => {
		const html = render({ items: [voucher()] });
		expect(html).toContain("$1.00 off in the shop");
		expect(html).toContain(`until ${formatDate(EXPIRES)}.`);
		expect(html).toContain("Use in the shop</button>");
		expect(html.match(/<button/g)).toHaveLength(1);
	});

	test("a percentage", () => {
		const html = render({ items: [voucher({ kind: "percent", value: 20 })] });
		expect(html).toContain("20% off in the shop");
	});

	test("nothing once it is used or expired, or for another voucher", () => {
		expect(render({ items: [] })).toBe("");
		expect(render({ items: [voucher({ gift: false })] })).toBe("");
		expect(render(undefined)).toBe("");
	});

	test("in German and Polish", () => {
		const items = [voucher()];
		expect(render({ items }, "de")).toContain("$1.00 Rabatt im Shop");
		expect(render({ items }, "pl")).toContain("Użyj w sklepie</button>");
	});
});

test("this year's gift wins over last year's", () => {
	const last = voucher({ id: "65f000000000000000000001" });
	const now = voucher({ id: "67d000000000000000000001" });
	const bought = voucher({ gift: false, id: "68f000000000000000000001" });
	expect(newestGift({ items: [last, now, bought] })?.id).toBe(now.id);
	expect(newestGift({ items: [now, last] })?.id).toBe(now.id);
	expect(newestGift({ items: [bought] })).toBeUndefined();
});
