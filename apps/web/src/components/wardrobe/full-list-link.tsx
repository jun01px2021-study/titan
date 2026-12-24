import Link from "next/link";

/** Where a short pick of effects, taunts and stances is shown: the way to all
 * of TF2's own (#1888). */
export function FullListLink() {
	return (
		<p className="text-muted-foreground text-sm">
			This is a short pick. Your{" "}
			<Link
				className="font-medium text-foreground underline underline-offset-2"
				href="/loadout/website"
			>
				Loadout
			</Link>{" "}
			has every Unusual effect, taunt and stance of TF2.
		</p>
	);
}
