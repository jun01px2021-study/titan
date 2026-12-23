import { ExchangeView } from "@/components/commerce/exchange-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";
import { BankMerchant } from "@/components/merchants/merchants";
import { BANK_PAGES, type BankTab } from "@/config/bank-pages";
import { listHref, type PageSearchParams, paramOf } from "@/lib/search-query";

/**
 * /bank and its tabs: the address says which tab is open. The tab and
 * `?want=plus` (what "Pay by trade" starts on) survive the sign-in.
 */
export async function BankRoute({
	searchParams,
	tab,
}: {
	searchParams: Promise<PageSearchParams>;
	tab: BankTab;
}) {
	const want = paramOf(await searchParams, "want");
	return (
		<>
			<BankMerchant />
			<RequireSignIn
				callbackURL={listHref(BANK_PAGES[tab].path, { want })}
				preview={<CurrencyWallet className="mb-6 max-w-md" />}
				title={BANK_PAGES[tab].title}
			>
				<ExchangeView />
			</RequireSignIn>
		</>
	);
}
