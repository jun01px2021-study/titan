// The chance that a use of a consumable fails (#310), shown before anyone uses
// it: a badge next to the item's other tags and a line that says what a failed
// use means. Nothing for an item that never fails.
import { Badge } from "@hype/ui/components/badge";
import { DicesIcon } from "lucide-react";

import { TypeExplanation } from "./item-type-info";

interface FailChanceItem {
	failChance?: number;
}

/** "5% chance to fail" badge. */
export function FailChanceBadge({ item }: { item: FailChanceItem }) {
	if (!item.failChance) {
		return null;
	}
	return <Badge variant="outline">{item.failChance}% chance to fail</Badge>;
}

/** What happens when a use fails, and what the item's type does. */
export function UseNotes({
	item,
}: {
	item: FailChanceItem & { typeExplanation?: string | null };
}) {
	return (
		<>
			{item.failChance ? (
				<p className="flex gap-2 rounded-md bg-muted/60 p-2.5 text-muted-foreground text-xs">
					<DicesIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
					<span>
						This item has a {item.failChance}% chance to fail when you use it. A
						failed use does nothing and still uses up the item.
					</span>
				</p>
			) : null}
			<TypeExplanation text={item.typeExplanation} />
		</>
	);
}
