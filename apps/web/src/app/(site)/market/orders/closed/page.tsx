import { OrdersPage } from "@/components/market/orders/orders-page";
import { ordersSeo } from "@/components/market/orders/views";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(ordersSeo("closed"));

export default function ClosedOrdersPage() {
	return <OrdersPage view="closed" />;
}
