import { wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import { PersonStandingIcon, SparklesIcon } from "lucide-react";

/** A faint sign in place of a look's picture: until it is drawn, or where it
 * cannot be. */
export function LookWait({ id }: { id: string }) {
	const Icon =
		wardrobeKindOf(id) === "unusual" ? SparklesIcon : PersonStandingIcon;
	return (
		<span className="grid size-full place-items-center">
			<Icon
				aria-hidden="true"
				className="size-2/5 max-h-12 max-w-12 text-muted-foreground opacity-50"
			/>
		</span>
	);
}
