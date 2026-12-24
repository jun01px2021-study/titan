"use client";

// Where Rafmod's makers write about the keys at hand (#919).

import { wikiPage } from "@hype/contracts/mvm/catalog/wiki";
import { cn } from "@hype/ui/lib/utils";
import { ExternalLinkIcon } from "lucide-react";

import { TOUCH_ROW } from "../touch";
import { useStandardOnly } from "./use-option-prefs";

/** A link to the wiki page of a block; none where only the stock game reads. */
export function WikiLink({ block }: { block: string }) {
	const [standardOnly] = useStandardOnly();
	const page = standardOnly ? null : wikiPage(block);
	return page ? (
		<a
			className={cn(
				"inline-flex items-center gap-1.5 text-muted-foreground text-sm hover:underline",
				TOUCH_ROW
			)}
			href={page}
			rel="noopener noreferrer"
			target="_blank"
		>
			Rafmod wiki
			<ExternalLinkIcon className="size-3.5" />
		</a>
	) : null;
}
