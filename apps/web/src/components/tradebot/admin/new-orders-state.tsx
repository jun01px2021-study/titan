"use client";

import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { PauseCircleIcon } from "lucide-react";
import Link from "next/link";

import { flagAnchor } from "@/components/admin/search/admin-search-index";

import { useBotConfig } from "../panel/use-bot-config";

/** The one switch for new orders: the site feature `botOrders`. */
const SWITCH_HREF = {
	hash: flagAnchor("botOrders"),
	pathname: "/admin/flags",
};

/** Whether the bot takes new orders, and where to pause or resume them. */
export function NewOrdersState() {
	const { data } = useBotConfig();
	if (data?.mode !== "bot") {
		return null;
	}
	if (data.ordersPaused) {
		return (
			<Alert>
				<PauseCircleIcon />
				<AlertTitle>New orders are paused</AlertTitle>
				<AlertDescription>
					<p>
						Players are told not to send items. Orders made before the pause go
						on as usual.{" "}
						<Link className="underline" href={SWITCH_HREF}>
							Resume new orders
						</Link>
					</p>
				</AlertDescription>
			</Alert>
		);
	}
	return (
		<p className="text-muted-foreground text-sm">
			The site takes new orders.{" "}
			<Link className="underline" href={SWITCH_HREF}>
				Pause new orders
			</Link>
		</p>
	);
}
