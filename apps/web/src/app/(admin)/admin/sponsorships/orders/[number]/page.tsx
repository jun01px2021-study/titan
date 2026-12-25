import { SERVER_ORDERS_PATH } from "@hype/contracts/support-sections";
import type { Metadata, Route } from "next";

import { RequestPage } from "@/components/admin/requests/request-page";

export const metadata: Metadata = { title: "Server order" };

/** One order of a server (mod+) and its conversation. */
export default function ServerOrderPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	return (
		<RequestPage
			back={{ href: SERVER_ORDERS_PATH as Route, label: "Server orders" }}
			params={params}
			path={SERVER_ORDERS_PATH}
		/>
	);
}
