import { Alert, AlertTitle } from "@hype/ui/components/alert";
import { EyeIcon } from "lucide-react";

/** On a game that is switched off, for the staff who try it (lib/staff-trial.ts). */
export function StaffTrialNote() {
	return (
		<Alert>
			<EyeIcon aria-hidden="true" />
			<AlertTitle>
				Players can't see this game yet. At the coin tables you play with your
				own Lucky Coins.
			</AlertTitle>
		</Alert>
	);
}
