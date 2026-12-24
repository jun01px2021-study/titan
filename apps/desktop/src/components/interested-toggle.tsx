import { Button } from "@hype/ui/components/button";
import { cn } from "cn";

import {
	interestText,
	NEEDED,
	type ServerInterest,
	useInterestToggle,
} from "../lib/interested";

/**
 * "Interested 2/5" on a quiet server's row (#1922): pressed while the player
 * waits for others there. Smaller than Connect, which stays the main action.
 */
export function InterestedToggle({
	className,
	interest,
	name,
}: {
	className?: string;
	interest: ServerInterest;
	/** The server's, for screen readers. */
	name: string;
}) {
	const { pending, toggle } = useInterestToggle();
	const text = interestText(interest.count);
	return (
		<Button
			aria-label={`${text}: ${name}`}
			aria-pressed={interest.mine}
			className={cn(
				"rounded-full tabular-nums",
				interest.mine && "bg-brand/15 hover:bg-brand/25",
				className
			)}
			disabled={pending}
			onClick={() => toggle(interest)}
			size="xs"
			title={
				interest.mine
					? "Not interested any more"
					: `At ${NEEDED} players, all of you get a notice with a Join button.`
			}
			variant="secondary"
		>
			{text}
		</Button>
	);
}
