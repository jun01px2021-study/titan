import { plainText } from "@hype/contracts/colour-codes";
import type { ItemHistory } from "@hype/contracts/item-history";
import { SHINY_LABEL } from "@hype/contracts/shiny";

import { headLabel } from "@/components/bounty-heads/head-text";

type Named = Pick<ItemHistory, "details" | "head" | "item">;

/**
 * The name of one copy in a page title and a shared picture: "Unusual Epic
 * Champion", without its quality when none is given, or whose head it is.
 */
export const historyName = (
	{ details, head, item }: Named,
	quality?: string
): string =>
	head
		? headLabel(head)
		: [
				item.shiny && SHINY_LABEL,
				details?.unusual && "Unusual",
				quality,
				plainText(item.name),
			]
				.filter(Boolean)
				.join(" ");
