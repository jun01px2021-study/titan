// What the buttons of the item window do on the server, and what they say after.
import { plainText } from "@hype/contracts/colour-codes";
import { shinyName } from "@hype/contracts/shiny";
import { unusualName } from "@hype/contracts/unusual-effects";
import { api } from "@/lib/api-client";
import { formatCredits } from "@/lib/format";
import type { FragmentOpenResult, InventoryRow } from "./types";

export type ActionKind =
	| "sell"
	| "delete"
	| "use"
	| "open-fragment"
	| "favourite";

/** Run an owner action and return the toast message. */
export async function runAction(
	kind: ActionKind,
	item: InventoryRow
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
			message: `${name} was successfully sold for ${formatCredits(payout, { unit: true })}.`,
		};
	}
	if (kind === "delete") {
		await api.delete(base);
		return { message: `${name} was deleted.` };
	}
	if (kind === "use") {
		const { message } = await api.post<{ message: string }>(`${base}/use`);
		return { message };
	}
	if (kind === "open-fragment") {
		// The server names what the fragment gave in `message`.
		const { message } = await api.post<FragmentOpenResult>(
			"/api/inventory/fragments/open",
			{ id: item.id }
		);
		return { message };
	}
	await api.post(`${base}/favourite`, { favourite: !item.favourite });
	return { message: item.favourite ? "Unfavourited" : "Favourited" };
}
