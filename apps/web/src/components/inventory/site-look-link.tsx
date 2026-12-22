import { siteItemOfFunction } from "@hype/contracts/site-items";
import { Button } from "@hype/ui/components/button";
import { ShirtIcon } from "lucide-react";
import Link from "next/link";

/**
 * Where a site look (#933) is put on: the Loadout's Site look for Flair, its
 * Cosmetics for a Wardrobe piece. Nothing for any other item.
 */
export function SiteLookLink({ fn }: { fn: string | null | undefined }) {
	const look = siteItemOfFunction(fn);
	if (!look) {
		return null;
	}
	return (
		<Button
			nativeButton={false}
			render={
				<Link
					href={
						look.source === "flair"
							? "/loadout?tab=site#look"
							: "/loadout?tab=cosmetics"
					}
				/>
			}
			size="sm"
			variant="outline"
		>
			<ShirtIcon />
			Wear it in your Loadout
		</Button>
	);
}
