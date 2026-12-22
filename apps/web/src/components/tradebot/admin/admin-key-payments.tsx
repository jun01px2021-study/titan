"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";

import { useUrlFilters } from "@/components/admin/kit/use-url-filters";

import { DonationsTab } from "./donations-tab";
import { OrdersTab } from "./orders-tab";
import { PaymentsTab } from "./payments-tab";
import { PayoutsTab } from "./payouts-tab";
import { TradeCasesTab } from "./trade-cases-tab";

const TABS = ["orders", "payments", "trades", "donations", "payouts"] as const;

// The open tab lives in the address bar with its filters (module constant:
// useUrlFilters wants a stable object).
const TAB_DEFAULTS = { tab: "orders" };

/** /admin/commerce/key-payments: orders, received items, trade cases (#1253), gifts and cash-outs. */
export function AdminKeyPayments() {
	const [{ tab }, set] = useUrlFilters(TAB_DEFAULTS);
	return (
		<Tabs
			onValueChange={(next) => set({ tab: String(next) })}
			value={TABS.find((t) => t === tab) ?? "orders"}
		>
			<TabsList className="flex-wrap">
				<TabsTrigger value="orders">Orders</TabsTrigger>
				<TabsTrigger value="payments">Payments</TabsTrigger>
				<TabsTrigger value="trades">Trade cases</TabsTrigger>
				<TabsTrigger value="donations">Donations</TabsTrigger>
				<TabsTrigger value="payouts">Cash-outs</TabsTrigger>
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
