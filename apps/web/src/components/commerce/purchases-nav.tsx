import { SubNav } from "@/components/site/sub-nav";

// Everything a player has bought from Titan, one tab each. What they bought
// from other players is a page of the Market with its tabs (#1334).
const ITEMS = [
	{ exact: true, href: "/billing", title: "Billing" },
	{ exact: true, href: "/orders", title: "Gem orders" },
	{ exact: true, href: "/supply/orders", title: "Supply orders" },
];

/** The tabs over billing and the two order lists. */
export function PurchasesNav() {
	return <SubNav items={ITEMS} label="Your purchases" />;
}
