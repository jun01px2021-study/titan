import {
	CoinsIcon,
	FlaskConicalIcon,
	GemIcon,
	GiftIcon,
	PackageIcon,
	ReceiptIcon,
	ServerIcon,
	ShoppingCartIcon,
	TruckIcon,
} from "lucide-react";
import type { Route } from "next";

import type { AdminNavGroup } from "@/config/admin-nav-types";

/** What players buy, and what staff give them. */
export const SHOP_NAV: AdminNavGroup = {
	icon: GiftIcon,
	items: [
		{
			description: "Give Titan+ or gems, make codes, set deals and stock",
			href: "/admin/commerce",
			icon: CoinsIcon,
			keywords: "commerce edit players",
			minRole: "admin",
			title: "Gifts, codes and deals",
		},
		{
			description: "Give a player a Titanium version of an item",
			href: "/admin/titanium",
			icon: GemIcon,
			keywords: "titanium distributor",
			minRole: "admin",
			title: "Give Titanium items",
		},
		{
			description: "Answer players who asked for a Titanium item",
			href: "/admin/titanium/requests" as Route,
			icon: GemIcon,
			keywords: "titanium tickets",
			minRole: "mod",
			queue: "titaniumRequests",
			title: "Titanium requests",
		},
		{
			description: "Players' sets, and giving one as a prize",
			href: "/admin/chemistry",
			icon: FlaskConicalIcon,
			minRole: "admin",
			title: "Chemistry Sets",
		},
		{
			description: "Edit, add, retire or discount an item",
			href: "/admin/items",
			icon: PackageIcon,
			// Same role as GET and PATCH /api/inventory/admin/items* and the
			// page (ITEM_PAGE_ROLES in components/admin/items/item-pages.ts).
			minRole: "admin",
			title: "Items",
		},
		{
			description: "Confirm metal orders and fix failed deliveries",
			href: "/admin/commerce/orders",
			icon: ShoppingCartIcon,
			keywords: "orders",
			minRole: "admin",
			title: "Shop orders",
		},
		{
			description: "Offers, orders to deliver and the daily drop",
			href: "/admin/supply",
			icon: TruckIcon,
			minRole: "admin",
			title: "Supply Store",
		},
		{
			description: "Answer players who ordered a server",
			href: "/admin/sponsorships/orders" as Route,
			icon: ShoppingCartIcon,
			keywords: "startup sponsored servers tickets",
			minRole: "mod",
			queue: "serverOrders",
			title: "Server orders",
		},
		{
			description: "Orders for a sponsored server",
			href: "/admin/support/servers",
			icon: ServerIcon,
			keywords: "sponsored servers",
			minRole: "root",
			title: "Sponsored servers",
		},
		{
			description: "Bills for sponsored servers",
			href: "/admin/support/invoices",
			icon: ReceiptIcon,
			keywords: "invoices sponsored",
			minRole: "root",
			title: "Server invoices",
		},
	],
	title: "Shop and gifts",
};
