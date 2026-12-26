import { SignInRequired } from "@/components/site/sign-in-required";
import { messagesFor } from "@/i18n/server";
import { translate } from "@/i18n/translate";
import { getMe } from "@/lib/session";

import { MyOrdersList } from "./my-market-orders";
import { ORDER_VIEWS, type OrdersView } from "./views";

/** One list of `/market/orders`; the layout draws what stands above it. */
export async function OrdersPage({ view }: { view: OrdersView }) {
	const [me, market] = await Promise.all([getMe(), messagesFor("market")]);
	return me ? (
		<MyOrdersList view={view} />
	) : (
		<SignInRequired
			callbackURL={ORDER_VIEWS[view].path}
			description={translate(
				market,
				"Buy orders and your sales history belong to your account."
			)}
		/>
	);
}
