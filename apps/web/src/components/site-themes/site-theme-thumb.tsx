import type { SiteThemeId } from "@hype/contracts/site-themes";
import { cn } from "@hype/ui/lib/utils";

/**
 * The small picture of a site theme (#1784): a page of the website in its
 * colours, by day on the left and by night on the right
 * (public/site-themes/<id>.svg).
 */
export function SiteThemeThumb({
	className,
	theme,
}: {
	className?: string;
	theme: SiteThemeId;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn("block bg-center bg-cover", className)}
			style={{ backgroundImage: `url("/site-themes/${theme}.svg")` }}
		/>
	);
}
