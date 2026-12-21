// The server half of a hub tab of the Contracts page (Daily, Bounties, and
// Campaign while the campaign sets are off): one read of
// `GET /api/progression/hub` with the tab's view, or the player's saved view
// when the URL holds none. Bounties shows the side objectives running on the
// servers (#865) and the board's merchant; Daily keeps the area above its
// cards free of banners for new players.
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import type { RunningSideQuests } from "@hype/contracts/sidequests";

import { ContractsMerchant } from "@/components/merchants/merchants";
import { apiGet, apiGetPublic } from "@/lib/api";
import type { PageSearchParams } from "@/lib/search-query";

import { ContractsHubPage } from "./contracts-hub-page";
import { type ContractsTab, savedView, scopeView, tabOfView } from "./hub-tabs";
import {
	DEFAULT_VIEW,
	hasViewParams,
	viewFromQuery,
	viewToQuery,
} from "./hub-url";
import { SideQuestsStrip } from "./side-quests-strip";

/** Side objectives running on the servers; a failed read hides the strip. */
async function runningSideObjectives(): Promise<RunningSideQuests | null> {
	try {
		return await apiGetPublic<RunningSideQuests>(
			"/api/progression/sidequests",
			{},
			{ revalidate: 15 }
		);
	} catch {
		return null;
	}
}

const readHub = (qs: string) =>
	apiGet<ContractsHub>(`/api/progression/hub${qs ? `?${qs}` : ""}`);

/**
 * A hub tab. `tab: "saved"` is the bare /contracts: it opens the tab of the
 * player's saved view (Daily for visitors and players who saved none), and
 * the page then shows that tab's address.
 */
export async function HubTab({
	params,
	tab: asked,
}: {
	params: PageSearchParams;
	tab: ContractsTab | "saved";
}) {
	const fromUrl = asked !== "saved" && hasViewParams(params);
	const urlView = viewFromQuery(params);
	const [hub, sideObjectives] = await Promise.all([
		readHub(fromUrl ? viewToQuery(savedView(urlView, asked)) : "use=saved"),
		asked === "daily" || asked === "campaign" ? null : runningSideObjectives(),
	]);
	const saved = fromUrl ? null : (hub.view?.filter ?? null);
	let tab: ContractsTab;
	if (asked === "saved") {
		// Campaign has its own page while its sets are on: a saved campaign
		// view opens Daily.
		tab = tabOfView(saved) === "bounties" ? "bounties" : "daily";
	} else {
		tab = asked;
	}
	const initialView = scopeView(
		fromUrl ? urlView : (saved ?? DEFAULT_VIEW),
		tab
	);
	return (
		<>
			{tab === "bounties" ? <ContractsMerchant /> : null}
			<ContractsHubPage
				banner={
					tab === "bounties" ? (
						<SideQuestsStrip className="mb-5" data={sideObjectives} />
					) : undefined
				}
				initial={hub}
				initialView={initialView}
				saved={saved}
				tab={tab}
			/>
		</>
	);
}
