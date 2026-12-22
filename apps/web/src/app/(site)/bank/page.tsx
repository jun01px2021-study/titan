import type { Metadata } from "next";

import { ExchangeView } from "@/components/commerce/exchange-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Your credits, gems and lucky coins in one place: convert gems, buy more, send to a friend and see where it all came from.",
	path: "/bank",
	title: "Bank",
});

export default function BankPage() {
	return (
		<RequireSignIn
			callbackURL="/bank"
			preview={<CurrencyWallet className="mb-6 max-w-md" />}
			title="Bank"
		>
			<ExchangeView />
		</RequireSignIn>
	);
}
