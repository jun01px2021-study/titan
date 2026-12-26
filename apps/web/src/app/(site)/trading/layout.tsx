import type { ReactNode } from "react";

import { MoreMessages } from "@/i18n/provider";
import { messagesFor } from "@/i18n/server";

/** The trade pages take their texts from the Market's list. */
export default async function TradingLayout({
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
