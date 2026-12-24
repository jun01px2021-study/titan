import { siteThemeOfItem } from "@hype/contracts/site-themes";
import { SiteThemeThumb } from "@/components/site-themes/site-theme-thumb";
import { TrySiteThemeButton } from "@/components/site-themes/try-site-theme-button";

/**
 * The preview of the website slot: the theme pointed at or worn, as a page of
 * the site, with the way to try it on the real one. It has no profile to show.
 */
export function SiteThemePreview({ itemId }: { itemId: string | undefined }) {
	const theme = siteThemeOfItem(itemId);
	return (
		<div className="grid gap-2 md:min-h-[310px] md:content-center">
			<div className="max-md:hidden">
				{theme ? (
					<SiteThemeThumb
						className="mx-auto aspect-[8/5] w-full max-w-md rounded-lg"
						theme={theme}
					/>
				) : (
					<p className="text-center text-muted-foreground text-sm">
						The website in its normal look.
					</p>
				)}
			</div>
			{theme ? (
				<TrySiteThemeButton
					className="max-md:h-11 md:justify-self-center"
					theme={theme}
				/>
			) : null}
		</div>
	);
}
