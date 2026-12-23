import { Badge } from "@hype/ui/components/badge";
import { BookCheckIcon } from "lucide-react";
import { GiftGlyph } from "@/components/items/gift-badge";
import { giftLine } from "@/components/items/gift-line";
import { itemKindLabel } from "@/components/items/item-type-info";
import { MvmOnlyBadge } from "@/components/items/mvm-only";
import { useItemPlaces } from "@/components/items/places/use-item-places";
import { UnusualPill } from "@/components/items/unusual-mark";
import type { InventoryRow } from "./types";

/** The badges under the name: kind, limited, Unusual, favourite, book, gift. */
export function InspectBadges({ item }: { item: InventoryRow }) {
	// The same question as the window's links (#1619): asked once.
	const { data: places } = useItemPlaces(item.itemId, item.id);
	return (
		<>
			<Badge variant="outline">{itemKindLabel(item)}</Badge>
			<MvmOnlyBadge item={item} />
			{item.limited ? <Badge>Limited</Badge> : null}
			{item.unusual ? <UnusualPill unusual={item.unusual} /> : null}
			{item.favourite ? <Badge variant="secondary">Favourite</Badge> : null}
			{(places?.book?.collected ?? item.inBook) ? (
				<Badge className="gap-1" variant="secondary">
					<BookCheckIcon aria-hidden />
					In your book
				</Badge>
			) : null}
			{item.gift ? (
				<Badge className="gap-1" variant="secondary">
					<GiftGlyph className="text-brand-text" />
					{giftLine(item.gift)}
				</Badge>
			) : null}
		</>
	);
}
