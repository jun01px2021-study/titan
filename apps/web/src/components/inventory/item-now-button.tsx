"use client";

import type { CatalogMine } from "@hype/contracts/item-catalog-schemas";
import { Button } from "@hype/ui/components/button";
import { PackageOpenIcon, WandIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { useFlags } from "@/hooks/use-flags";
import { useT } from "@/i18n/provider";
import { itemNow, useWishBusy } from "./item-now";
import { useMine } from "./use-mine";

type Look = Pick<
	ComponentProps<typeof Button>,
	"className" | "size" | "variant"
>;

/**
 * "Open" or "Use" on a copy the player has, done on this very page (#2030).
 * Nothing for an item without such an action, or for a chest under 18.
 */
export function ItemNowButton({
	copy,
	onPress,
	size = "sm",
	...look
}: Look & {
	copy: CatalogMine["copy"] | undefined;
	/** Closes the window the button is in, for one. */
	onPress?: () => void;
}) {
	const t = useT();
	const { minor } = useFlags();
	const busy = useWishBusy(copy?.id ?? "");
	if (!copy?.action || (minor && copy.action === "open")) {
		return null;
	}
	const use = copy.action === "use";
	return (
		<Button
			busy={busy}
			onClick={() => {
				onPress?.();
				itemNow({ copyId: copy.id, want: "now" });
			}}
			size={size}
			{...look}
		>
			{use ? <WandIcon /> : <PackageOpenIcon />}
			{use ? t("Use") : t("Open")}
		</Button>
	);
}

/** The same for an item just bought, once the server says which copy it is. */
export function BoughtNow({
	itemId,
	...look
}: Look & { itemId: string; onPress?: () => void }) {
	const mine = useMine(itemId);
	return <ItemNowButton copy={mine?.copy} {...look} />;
}
