"use client";

// A Paint Can in the shop (#1357): its paint on the shopper's own name, and
// what buying it does. The Custom Paint Can shows every colour flowing and
// says the colour is picked when it is used.
import { PAINTABLE_WORDS } from "@hype/contracts/item-paint";
import { useMe } from "@/hooks/use-me";

import { canLookOf, isCustomCan } from "./paint-look";
import { PaintedText, PaintSwatch } from "./paint-swatch";

export function PaintShopNote({
	item,
}: {
	item: { effect?: string | null; name: string; type: string };
}) {
	const { data: me } = useMe();
	const look = canLookOf({
		effect: item.effect,
		name: item.name,
		type: item.type,
	});
	if (!look) {
		return null;
	}
	const custom = isCustomCan(look);
	const shownName = me?.user?.name || "Your name";
	return (
		<div className="grid gap-3 rounded-lg bg-tint p-3">
			<div className="flex items-center gap-3">
				<PaintSwatch className="size-10 rounded-md" spec={look.spec} />
				<div className="min-w-0">
					<p className="text-muted-foreground text-xs">
						{custom ? "Paint Color: any you pick" : "Paint Color"}
					</p>
					<p className="truncate font-semibold text-lg leading-tight">
						<PaintedText spec={look.spec}>{shownName}</PaintedText>
					</p>
				</div>
			</div>
			<p className="text-muted-foreground text-xs">
				{custom
					? `When you use it, pick one colour, or 2 to 8 colours that flow or pulse, then choose a ${PAINTABLE_WORDS} you own.`
					: `Use it from your inventory on a ${PAINTABLE_WORDS} you own.`}{" "}
				That copy shows the paint everywhere: chat, your profile, item cards and
				in game. Painting it again replaces the colour; removing the paint does
				not give the can back.
			</p>
		</div>
	);
}
