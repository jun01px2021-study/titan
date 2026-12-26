"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useState } from "react";

import {
	SUPPLY_ADMIN_PAGES,
	type SupplyAdminTab,
} from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";

import { OffersTable } from "./offers-table";
import { type OrdersOfferFilter, OrdersQueue } from "./orders-queue";
import { RotationTab } from "./rotation/rotation-tab";

const TABS = Object.keys(SUPPLY_ADMIN_PAGES) as SupplyAdminTab[];

/**
 * /admin/supply and its tabs: the offers Titan sells, the orders players
 * placed and the daily rotation. "Buyers" on an offer opens the order queue
 * on that offer, every status, with the offer in the address.
 */
export function SupplyAdmin({ isRoot }: { isRoot: boolean }) {
	const [tab, select] = usePageTab(SUPPLY_ADMIN_PAGES, "offers", "Admin");
	const [buyersOf, setBuyersOf] = useState<OrdersOfferFilter | null>(null);
	const showBuyers = (offer: OrdersOfferFilter) => {
		setBuyersOf({ id: offer.id, title: offer.title });
		select("orders", { offer: offer.id, status: "all" });
	};
	return (
		<Tabs
			onValueChange={(value) => select(value as SupplyAdminTab)}
			value={tab}
		>
			<TabsList>
				{TABS.map((key) => (
					<TabsTrigger key={key} value={key}>
						{SUPPLY_ADMIN_PAGES[key].label}
					</TabsTrigger>
				))}
			</TabsList>
			<TabsContent className="pt-4" value="offers">
				<OffersTable isRoot={isRoot} onBuyers={showBuyers} />
			</TabsContent>
			<TabsContent className="pt-4" value="orders">
				<OrdersQueue opened={buyersOf} />
			</TabsContent>
			<TabsContent className="pt-4" value="rotation">
				<RotationTab onBuyers={showBuyers} />
			</TabsContent>
		</Tabs>
	);
}
