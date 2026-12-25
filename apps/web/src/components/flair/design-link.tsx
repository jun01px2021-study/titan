import type { FlairKind } from "@hype/contracts/flair-catalog";
import { Button } from "@hype/ui/components/button";
import { PaletteIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/** Where a player makes a look of their own (#1783, #1630). */
const DESIGNERS: Partial<Record<FlairKind, string>> = {
	frame: "/workshop/designer?kind=avatar-frame",
	nameplate: "/workshop/designer?kind=nameplate",
	nameStyle: "/workshop/designer?kind=name-style",
	siteTheme: "/theme",
	theme: "/theme",
};

/** From a slot to the page where a player designs what goes in it. */
export function DesignLink({
	editing = false,
	kind,
}: {
	/** The page opens with the design worn in the slot. */
	editing?: boolean;
	kind: FlairKind;
}) {
	const href = DESIGNERS[kind];
	return href ? (
		<Button
			className="max-md:h-11 md:self-start"
			nativeButton={false}
			render={<Link href={href as Route} />}
			variant="outline"
		>
			<PaletteIcon aria-hidden="true" />
			{editing ? "Edit in the theme designer" : "Design your own"}
		</Button>
	) : null;
}
