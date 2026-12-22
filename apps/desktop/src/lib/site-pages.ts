// titan.tf pages: shown inside the launcher (pages/site.tsx) on Windows and
// macOS, in the browser on Linux (src-tauri/src/site_view.rs says why).
import { toast } from "sonner";

import { goTo } from "./nav-history";
import { call, errorMessage, isTauri } from "./tauri";

export const SITE_INSIDE = !(
	isTauri() && navigator.userAgent.includes("Linux")
);

/** The feed's page on the site; "Feed" in the sidebar. */
export const FEED_PATH = "/activity";

/** Opens a page of the site, such as `/u/<steamId>`. */
export function openSitePage(path: string) {
	if (SITE_INSIDE) {
		goTo(`site${path}`);
		return;
	}
	call("open_site", { path }).catch((error: unknown) =>
		toast.error(errorMessage(error))
	);
}
