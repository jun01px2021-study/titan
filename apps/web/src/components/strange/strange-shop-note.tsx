import { strangeToolKind } from "@hype/contracts/strange-tools";

/** A Strangifier or a transfer tool in the shop (#1358): what buying it does. */
export function StrangeShopNote({ type }: { type: string }) {
	const kind = strangeToolKind(type);
	if (!kind) {
		return null;
	}
	return (
		<p className="rounded-lg bg-tint p-3 text-muted-foreground text-xs">
			{kind === "strangifier"
				? "Use it from your inventory on an item you own that you can equip. The item counts your kills on our servers while you have it equipped, and its rank goes up with them. The count stays on that one item, also when you trade it."
				: "Use it from your inventory: pick a Strange item, then another Strange copy of the same item. All kills move to that copy, and the first one starts at 0 again."}
		</p>
	);
}
