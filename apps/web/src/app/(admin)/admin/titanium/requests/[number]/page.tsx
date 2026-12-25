import { TITANIUM_REQUESTS_PATH } from "@hype/contracts/support-sections";
import type { Metadata, Route } from "next";

import { RequestPage } from "@/components/admin/requests/request-page";

export const metadata: Metadata = { title: "Titanium request" };

/** One request for a Titanium item (mod+) and its conversation. */
export default function TitaniumRequestPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	return (
		<RequestPage
			back={{
				href: TITANIUM_REQUESTS_PATH as Route,
				label: "Titanium requests",
			}}
			params={params}
			path={TITANIUM_REQUESTS_PATH}
		/>
	);
}
