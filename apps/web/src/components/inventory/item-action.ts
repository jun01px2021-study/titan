// What the buttons of the item window do on the server, and what they say after.
import { plainText } from "@hype/contracts/colour-codes";
import { shinyName } from "@hype/contracts/shiny";
import { unusualName } from "@hype/contracts/unusual-effects";
import type { Translate } from "@/i18n/translate";
import { api } from "@/lib/api-client";
import { formatCredits } from "@/lib/format";
import type { FragmentOpenResult, InventoryRow } from "./types";

export type ActionKind = "sell" | "delete" | "use" | "open-fragment";

/** Run an owner action and return the toast message. */
export async function runAction(
	kind: ActionKind,
	item: InventoryRow,
	t: Translate
): Promise<{ message: string; credits?: boolean }> {
	const name = shinyName(
		item.shiny,
		unusualName(item.unusual, `${item.quality} ${plainText(item.name)}`)
	);
	const base = `/api/inventory/items/${item.id}`;
	if (kind === "sell") {
		const { payout } = await api.post<{ payout: number }>(`${base}/sell`);
		return {
			credits: true,
			message: t("{item} was successfully sold for {credits}.", {
				item: name,
				credits: formatCredits(payout, { unit: true }),
			}),
		};
	}
	if (kind === "delete") {
		await api.delete(base);
		return { message: t("{item} was deleted.", { item: name }) };
	}
	if (kind === "use") {
		const { message } = await api.post<{ message: string }>(`${base}/use`);
		return { message };
	}
	// The server names what the fragment gave in `message`.
	const { message } = await api.post<FragmentOpenResult>(
		"/api/inventory/fragments/open",
		{ id: item.id }
	);
	return { message };
}
