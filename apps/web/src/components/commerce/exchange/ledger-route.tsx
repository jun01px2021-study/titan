import { Button } from "@hype/ui/components/button";
import Link from "next/link";

import { HistoryView } from "@/components/commerce/exchange/history-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";
import { LEDGER_PAGES, type LedgerView } from "@/config/ledger-pages";
import { type PageSearchParams, paramOf } from "@/lib/search-query";

/**
 * /bank/history and /bank/history/items (`?currency&kind&from&to`): the
 * signed-in player's own ledger, under their leather wallet (#968).
 */
export async function LedgerRoute({
	searchParams,
	view,
}: {
	searchParams: Promise<PageSearchParams>;
	view: LedgerView;
}) {
	const params = await searchParams;
	return (
		<RequireSignIn
			callbackURL={LEDGER_PAGES[view].path}
			preview={<CurrencyWallet className="mb-6 max-w-md" />}
			title={LEDGER_PAGES[view].title}
		>
			<HistoryView
				actions={
					<>
						<Button
							nativeButton={false}
							render={<Link href="/bank" />}
							variant="outline"
						>
							Bank
						</Button>
						<Button
							nativeButton={false}
							render={<Link href="/bank/tickets" />}
							variant="outline"
						>
							Reward tickets
						</Button>
					</>
				}
				description="Every change to your XP, credits, gems and lucky coins, and every item you got or gave away, newest first. Other players cannot see it."
				initial={{
					currency: paramOf(params, "currency"),
					from: paramOf(params, "from"),
					kind: paramOf(params, "kind"),
					to: paramOf(params, "to"),
				}}
				notice={<CurrencyWallet className="mb-6 max-w-md" />}
				scope={{
					api: "/api/commerce/ledger",
					empty:
						"XP, rewards, purchases, market sales, trades and conversions are listed here as they happen.",
					items: {
						empty:
							"Items you unbox, buy, trade, sell or win are listed here as they happen.",
						page: LEDGER_PAGES.items.path,
					},
					page: LEDGER_PAGES.wallet.path,
				}}
				title={LEDGER_PAGES[view].title}
				view={view}
			/>
		</RequireSignIn>
	);
}
