"use client";

import type { SiteThemeId } from "@hype/contracts/site-themes";
import { Button } from "@hype/ui/components/button";
import { DialogClose } from "@hype/ui/components/dialog";
import { EyeIcon } from "lucide-react";

import { useLook } from "@/hooks/use-look";
import { startTry } from "./try-store";

/**
 * "Try it" of a site theme (#1784), in the window that shows the item: the
 * window closes, so the page in the theme is there to see. Nothing while the
 * theme is worn already.
 */
export function TrySiteThemeButton({
	className,
	theme,
}: {
	className?: string;
	theme: SiteThemeId;
}) {
	const { look } = useLook();
	if (look.siteTheme === theme) {
		return null;
	}
	return (
		<DialogClose
			onClick={() => startTry(theme)}
			render={<Button className={className} variant="outline" />}
		>
			<EyeIcon />
			Try it for 60 seconds
		</DialogClose>
	);
}
