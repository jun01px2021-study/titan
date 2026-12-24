"use client";

import type { SantaEventView } from "@hype/contracts/secret-santa";
import { GiftIcon } from "lucide-react";

import { stampText } from "@/components/secret-santa/format";
import { useShownZone } from "@/hooks/use-viewer-zone";

/**
 * When the Secret Santa gifts open, on the viewer's clock (#1892). Nothing
 * once the event is over or was cancelled.
 */
export function SantaOpens({
	event,
}: {
	event: Pick<SantaEventView, "schedule" | "stage">;
}) {
	const zone = useShownZone();
	if (event.stage === "done" || event.stage === "cancelled") {
		return null;
	}
	return (
		<p className="flex gap-2 text-pretty text-sm">
			<GiftIcon
				aria-hidden="true"
				className="mt-0.5 size-4 shrink-0 text-muted-foreground"
			/>
			<span className="min-w-0">
				{event.stage === "open"
					? "Secret Santa gifts are open."
					: `Secret Santa gifts open ${stampText(event.schedule.opensAt, zone)}.`}
			</span>
		</p>
	);
}
