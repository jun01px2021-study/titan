import { SignInRequired } from "@/components/site/sign-in-required";
import { getMe } from "@/lib/session";

import { MyOrdersList } from "./my-market-orders";
import { ORDER_VIEWS, type OrdersView } from "./views";

/** One list of `/market/orders`; the layout draws what stands above it. */
export async function OrdersPage({ view }: { view: OrdersView }) {
	const me = await getMe();
	return me ? (
		<MyOrdersList view={view} />
	) : (
		<SignInRequired
			callbackURL={ORDER_VIEWS[view].path}
			description="Buy orders and your sales history belong to your account."
		/>
	);
}
