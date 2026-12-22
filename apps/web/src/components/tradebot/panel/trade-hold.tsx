"use client";

import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { useQuery } from "@tanstack/react-query";
import { TimerIcon } from "lucide-react";

import { api } from "@/lib/api-client";
import { countLabel, formatDate } from "@/lib/format";

interface TradeHold {
	/** Whole days Steam would hold a trade sent now. */
	days: number;
	endsAt: string | null;
	status: "clear" | "held" | "unknown";
}

/** The server keeps an answer this long too, and limits how often it is asked. */
const FRESH_MS = 10 * 60_000;

/** Said before an order: Steam would hold this player's trade, and for how long. */
export function TradeHoldNotice() {
	const { data } = useQuery({
		queryFn: () => api.get<{ hold: TradeHold }>("/api/tradebot/trade-hold"),
		queryKey: ["tradebot", "trade-hold"],
		refetchOnWindowFocus: false,
		retry: false,
		staleTime: FRESH_MS,
	});
	const hold = data?.hold;
	if (hold?.status !== "held") {
		return null;
	}
	return (
		<Alert>
			<TimerIcon />
			<AlertTitle>Steam would hold your trade</AlertTitle>
			<AlertDescription>
				<p>
					A trade you send now is held for {countLabel(hold.days, "day")}
					{hold.endsAt ? `, until ${formatDate(hold.endsAt)}` : ""}, and the bot
					does not take held trades. Turn on the{" "}
					<a
						className="underline"
						href="https://store.steampowered.com/mobile"
						rel="noopener noreferrer"
						target="_blank"
					>
						Steam Guard Mobile Authenticator
					</a>
					. Trades are instant once it has been on for 7 days.
				</p>
			</AlertDescription>
		</Alert>
	);
}
