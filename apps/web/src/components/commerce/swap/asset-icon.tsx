import { cn } from "@hype/ui/lib/utils";
import { CreditCardIcon } from "lucide-react";

import type { Asset } from "./pairs";

const ART: Record<Exclude<Asset, "card">, string> = {
	credits: "/art/currency/credits-96.webp",
	gems: "/art/currency/gems-96.webp",
	keys: "/art/tf2/crate-key.webp",
	plus: "/art/tf2/service-medal.webp",
	refined: "/art/tf2/refined-pile-1.webp",
};

/** The picture of what is paid or received; its name is always beside it. */
export function AssetIcon({
	asset,
	className,
}: {
	asset: Asset;
	className?: string;
}) {
	if (asset === "card") {
		return (
			<CreditCardIcon
				aria-hidden="true"
				className={cn("size-6 shrink-0", className)}
			/>
		);
	}
	return (
		// biome-ignore lint/performance/noImgElement: a small static picture; next/image adds nothing here.
		<img
			alt=""
			className={cn("size-6 shrink-0 object-contain", className)}
			height={24}
			src={ART[asset]}
			width={24}
		/>
	);
}
