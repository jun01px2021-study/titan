// The words of one change of which servers have a map pool or a template
// (titantf/titan#690).
import type { ServerChange } from "@hype/contracts/staff-server-changes";

/** "Put on Dustbowl 1, MvM 2. Taken off Koth 3." */
export function changeText({ off, on }: Pick<ServerChange, "off" | "on">) {
	const lines = [
		on.length > 0 ? `Put on ${on.join(", ")}.` : "",
		off.length > 0 ? `Taken off ${off.join(", ")}.` : "",
	];
	return lines.filter(Boolean).join(" ");
}

/** What the undo of this change does, for its confirmation. */
export function undoText(
	{ off, on }: Pick<ServerChange, "off" | "on">,
	noun: "map pool" | "template"
): string {
	const lines = [
		on.length > 0
			? `${on.join(", ")}: back on the ${noun} from before, or on none.`
			: "",
		off.length > 0 ? `${off.join(", ")}: back on this ${noun}.` : "",
	];
	return `${lines.filter(Boolean).join(" ")} Servers read it at their next map change.`;
}
