import type { ReactNode } from "react";

import { MoreMessages } from "@/i18n/provider";
import { messagesFor } from "@/i18n/server";

/** Every Market page has the Market's texts in the viewer's language. */
export default async function MarketLayout({
	children,
}: {
	children: ReactNode;
}) {
	return (
		<MoreMessages messages={await messagesFor("market")}>
			{children}
		</MoreMessages>
	);
}
