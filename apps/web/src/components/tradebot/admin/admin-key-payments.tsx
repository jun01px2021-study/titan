"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";

import {
	KEY_PAYMENT_PAGES,
	type KeyPaymentTab,
} from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";

import { DonationsTab } from "./donations-tab";
import { OrdersTab } from "./orders-tab";
import { PaymentsTab } from "./payments-tab";
import { PayoutsTab } from "./payouts-tab";
import { TradeCasesTab } from "./trade-cases-tab";

const TABS = Object.keys(KEY_PAYMENT_PAGES) as KeyPaymentTab[];

/** /admin/commerce/key-payments and its tabs: orders, received items, trade cases (#1253), gifts and cash-outs. */
export function AdminKeyPayments() {
	const [tab, select] = usePageTab(KEY_PAYMENT_PAGES, "orders", "Admin");
	return (
		<Tabs onValueChange={(next) => select(next as KeyPaymentTab)} value={tab}>
			<TabsList className="flex-wrap">
				{TABS.map((key) => (
					<TabsTrigger key={key} value={key}>
						{KEY_PAYMENT_PAGES[key].label}
					</TabsTrigger>
				))}
			</TabsList>
			<TabsContent className="pt-3" value="orders">
				<OrdersTab />
			</TabsContent>
			<TabsContent className="pt-3" value="payments">
				<PaymentsTab />
			</TabsContent>
			<TabsContent className="pt-3" value="trades">
				<TradeCasesTab />
			</TabsContent>
			<TabsContent className="pt-3" value="donations">
				<DonationsTab />
			</TabsContent>
			<TabsContent className="pt-3" value="payouts">
				<PayoutsTab />
			</TabsContent>
		</Tabs>
	);
}
