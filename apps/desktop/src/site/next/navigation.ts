// `next/navigation` for the website's components drawn in the launcher
// (#677). They sit on the launcher's Feed page, which stands for the site's
// /activity; going somewhere opens that page of the site inside the launcher.
import { useHistorySearch } from "../../lib/nav-history";
import { openSitePage } from "../../lib/site-pages";
import { feedPathOf } from "../feed-address";
import { SITE_PAGE_KEY, siteQueries } from "../queries";

/** /activity, or the page of the feed's open tab. */
export const usePathname = () => feedPathOf(useHistorySearch());

/** The window's own query. */
export const useSearchParams = () => new URLSearchParams(useHistorySearch());

const router = {
	back: () => window.history.back(),
	forward: () => window.history.forward(),
	prefetch: () => undefined,
	push: (href: string) => openSitePage(href),
	// What the website's server would read for the page (a group chat).
	refresh: () => {
		siteQueries
			.invalidateQueries({ queryKey: SITE_PAGE_KEY })
			.catch(() => undefined);
	},
	replace: (href: string) => openSitePage(href),
};

export const useRouter = () => router;
