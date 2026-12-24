import type { ThemeLook } from "@hype/contracts/theme-look";

import { OwnSiteScene } from "@/components/site-themes/own-site-scene";
import { SiteThemeMockupPage } from "@/components/site-themes/site-theme-mockup-page";

/** A page of the website in the unsaved look (#1947), for the preview's frame. */
export const PreviewSite = ({ look }: { look: ThemeLook }) => (
	<>
		<OwnSiteScene look={look} />
		<SiteThemeMockupPage />
	</>
);
