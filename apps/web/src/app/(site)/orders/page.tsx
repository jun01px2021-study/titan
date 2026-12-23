import type { Metadata } from "next";

import { OrdersView } from "@/components/commerce/orders-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "Orders" };

export default async function OrdersPage({
	searchParams,
}: {
	searchParams: Promise<{ q?: string }>;
}) {
	const { q = "" } = await searchParams;
	return (
		<RequireSignIn callbackURL="/orders" title="Orders">
			<OrdersView query={q} />
		</RequireSignIn>
	);
}
