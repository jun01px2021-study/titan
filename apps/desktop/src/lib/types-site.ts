// The titan.tf page inside the launcher's window (src-tauri/src/site_view.rs):
// its commands and events.

/** Where a titan.tf page sits in the window, in CSS pixels. */
export interface SiteArea {
	height: number;
	width: number;
	x: number;
	y: number;
}

export interface SiteViewCommands {
	/** Whether titan.tf answers at all. */
	site_reachable: { args: undefined; result: boolean };
	/** One page back inside the titan.tf page; false at its first page. */
	site_view_back: { args: undefined; result: boolean };
	/** The titan.tf page on screen, in the system browser. */
	site_view_browser: { args: undefined; result: null };
	site_view_close: { args: undefined; result: null };
	/** A titan.tf page inside the window, hidden until it is placed. */
	site_view_open: {
		args: { area: SiteArea; background: string; dark: boolean; path: string };
		result: null;
	};
	/** Moves and shows the page; null hides it. */
	site_view_place: { args: { area: SiteArea | null }; result: null };
	site_view_reload: { args: undefined; result: null };
	site_view_theme: { args: { dark: boolean }; result: null };
}

export interface SiteEvents {
	/** A page inside the launcher wants to join this server. */
	"site://connect": string;
	/** The page went to this other host before it showed (a redirect). */
	"site://failed": string;
	"site://loading": boolean;
	/** The page inside the launcher asked to sign in. */
	"site://sign-in": null;
	"site://title": string;
}
