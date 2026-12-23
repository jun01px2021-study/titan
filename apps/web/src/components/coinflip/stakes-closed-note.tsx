import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { CoinsIcon } from "lucide-react";

/** Why Coinflips and the Super Jackpot take no items right now (#1770). */
export function StakesClosedNote() {
	return (
		<Alert>
			<CoinsIcon />
			<AlertTitle>Closed while the stakes change to Lucky Coins</AlertTitle>
			<AlertDescription>
				You can't bet items any more. Items waiting in an open game go back to
				their owner's inventory.
			</AlertDescription>
		</Alert>
	);
}
