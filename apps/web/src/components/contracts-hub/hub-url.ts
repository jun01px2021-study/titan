// The hub's filters and sort live in the URL of their tab
// (`/contracts/bounties?kind=side&sort=reward`, format in
// `@hype/contracts/contracts-hub-view`), so a filtered view can be shared and
// survives a reload. Unknown values drop out; old `?show=` links still open
// the view they meant.
import { DEFAULT_VIEW, type HubView } from "@hype/contracts/contracts-hub-view";

import { type ContractsTab, tabViewHref } from "./hub-tabs";

export {
	DEFAULT_VIEW,
	hasViewParams,
	isDefaultView,
	viewFromQuery,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";

/** The page URL of a view on its tab; the default view is the bare tab. */
export const viewHref = (view: HubView, tab: ContractsTab = "daily"): string =>
	tabViewHref(tab, view);

/** The view with only these fields changed from the default. */
export const viewOf = (over: Partial<HubView>): HubView => ({
	...DEFAULT_VIEW,
	...over,
});
