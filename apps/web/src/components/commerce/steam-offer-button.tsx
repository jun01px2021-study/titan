import { Button } from "@hype/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";

/** Opens a trade offer of Titan Bot on Steam, where the player accepts it. */
export function SteamOfferButton({
	className,
	offerId,
	size = "lg",
}: {
	className?: string;
	offerId: string;
	size?: "lg" | "xs";
}) {
	return (
		<Button
			className={className}
			nativeButton={false}
			render={
				<a
					href={`https://steamcommunity.com/tradeoffer/${offerId}/`}
					rel="noopener noreferrer"
					target="_blank"
				/>
			}
			size={size}
		>
			Open trade offer
			<ExternalLinkIcon data-icon="inline-end" />
		</Button>
	);
}
