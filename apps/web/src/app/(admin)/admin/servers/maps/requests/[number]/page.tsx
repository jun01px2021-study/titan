import { MAP_REQUEST_THREADS_PATH } from "@hype/contracts/support-sections";
import type { Metadata } from "next";

import { RequestPage } from "@/components/admin/requests/request-page";

export const metadata: Metadata = { title: "Map request" };

/** The conversation of one map request (mod+); it is decided in the list. */
export default function MapRequestThreadPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	return (
		<RequestPage
			back={{ href: "/admin/servers/maps", label: "Map requests" }}
			params={params}
			path={MAP_REQUEST_THREADS_PATH}
		/>
	);
}
