"use client";

import { useFlags } from "@/hooks/use-flags";
import { type Dated, STATUS_LABEL, statusNow } from "./titan2-data";

/** A part's status on the TITAN 2.0 page. One with a flag follows the flag. */
export function Sticker(part: Dated) {
	const status = statusNow(part, useFlags());
	return (
		<span className="t2-sticker" data-status={status}>
			{STATUS_LABEL[status]}
		</span>
	);
}
