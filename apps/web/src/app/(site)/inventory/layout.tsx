import type { ReactNode } from "react";

import { MoreMessages } from "@/i18n/provider";
import { messagesFor } from "@/i18n/server";

/** Every inventory page has the inventory's texts in the viewer's language. */
export default async function InventoryLayout({
	children,
}: {
	children: ReactNode;
}) {
	return (
		<MoreMessages messages={await messagesFor("inventory")}>
			{children}
		</MoreMessages>
	);
}
