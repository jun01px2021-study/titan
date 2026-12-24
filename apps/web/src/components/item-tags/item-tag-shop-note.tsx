import { ITEM_TAGS, itemTagKind } from "@hype/contracts/item-tags";

/** A Naming Tag or a Description Tag in the shop (#1358): what buying it does. */
export function ItemTagShopNote({ type }: { type: string }) {
	const kind = itemTagKind(type);
	if (!kind) {
		return null;
	}
	return (
		<p className="rounded-lg bg-tint p-3 text-muted-foreground text-xs">
			Use it from your inventory on an item you own: write up to{" "}
			{ITEM_TAGS[kind].maxLength} characters and see them on the item first.
			They stay on that one item, also when you trade it. Writing again replaces
			them; removing them is free, but does not give the {type} back.
		</p>
	);
}
