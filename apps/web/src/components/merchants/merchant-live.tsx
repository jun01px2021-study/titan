"use client";

// The merchants on their pages' live data. Loaded on demand by
// merchants.tsx, with the 3D stage and merchants.json, so none of it is in a
// page's first load.

import { merchantById } from "@hype/contracts/merchants";
import { usePathname } from "next/navigation";
import { useState } from "react";

import type { BoardTab } from "@/components/contracts-hub/hub-tabs";
import { useMe } from "@/hooks/use-me";

import {
	campaignNews,
	communityNews,
	contractsNews,
	dailyNews,
	mineNews,
	teamNews,
	workshopNews,
} from "./handler-news";
import { type HandlerTopic, handlerTopic } from "./handler-topics";
import {
	bankNews,
	type MerchantNews,
	marketNews,
	supplyNews,
} from "./merchant-events";
import {
	useBankFeed,
	useCampaignFeed,
	useContractsFeed,
	useHandlerFact,
	useMarketFeed,
	useSupplyFeed,
	useTeamFeed,
} from "./merchant-feeds";
import { readMemory } from "./merchant-memory";
import { MerchantScene } from "./merchant-scene";
import type { MerchantStance } from "./merchant-stage";

const QUARTERMASTER = merchantById("quartermaster");
const BROKER = merchantById("broker");
const HANDLER = merchantById("handler");
const VAULTKEEPER = merchantById("vaultkeeper");

export function QuartermasterLive() {
	const page = useSupplyFeed();
	return (
		<MerchantScene
			merchant={QUARTERMASTER}
			news={page ? supplyNews(page) : null}
		/>
	);
}

export function BrokerLive() {
	const pulse = useMarketFeed();
	return (
		<MerchantScene merchant={BROKER} news={pulse ? marketNews(pulse) : null} />
	);
}

/** The Guild tab: he has no news of it, so he keeps to small talk. */
const NO_NEWS: MerchantNews[] = [];

/** What he can say about each contracts page; null until its data is in. */
function useHandlerNews(): Record<HandlerTopic, MerchantNews[] | null> {
	const { data: me } = useMe();
	const hub = useContractsFeed();
	// `me` is null for a visitor, whose Campaign tab has no data to wait for.
	const campaigns = useCampaignFeed();
	const viewed = me === null ? null : campaigns;
	const team = useTeamFeed();
	const community = useHandlerFact("community");
	const workshop = useHandlerFact("workshop");
	const mine = useHandlerFact("mine");
	// The contracts he told about before this visit are not new any more.
	const [seen] = useState(() => new Set(readMemory("handler").seen));
	const board = (tab: BoardTab) => (hub ? contractsNews(hub, seen, tab) : null);
	return {
		campaign: viewed === undefined ? null : campaignNews(viewed),
		community: community.fact
			? communityNews(community.fact, community.at)
			: null,
		daily: hub ? dailyNews(hub) : null,
		elite: board("elite"),
		guild: NO_NEWS,
		market: board("market"),
		mine: mine.fact ? mineNews(mine.fact) : null,
		side: board("side"),
		team: team ? teamNews(team) : null,
		workshop: workshop.fact ? workshopNews(workshop.fact) : null,
	};
}

/** On every contracts page: he stays while the page under him changes. */
export function HandlerLive() {
	const topic = handlerTopic(usePathname());
	const news = useHandlerNews();
	return (
		<MerchantScene
			compact
			merchant={HANDLER}
			news={topic ? news[topic] : null}
			topic={topic ?? undefined}
		/>
	);
}

/** How he stands on each board tab (#1667): Elite work makes him nervous. */
const STANCES: Record<BoardTab, MerchantStance> = {
	elite: { act: { clip: "loser" } },
	market: {},
	side: { held: "melee" },
};

/** In a board tab's banner: only him; the banner shows what he says. */
export function BoardHandlerLive({
	onSay,
	tab,
}: {
	onSay: (text: string) => void;
	tab: BoardTab;
}) {
	const news = useHandlerNews();
	return (
		<MerchantScene
			merchant={HANDLER}
			news={news[tab]}
			onSay={onSay}
			stance={STANCES[tab]}
			topic={tab}
		/>
	);
}

export function VaultkeeperLive() {
	const { data: me } = useMe();
	const bank = useBankFeed();
	// `me` is null for a visitor and undefined while it loads.
	const facts = me === null ? null : bank;
	return (
		<MerchantScene
			merchant={VAULTKEEPER}
			news={facts === undefined ? null : bankNews(facts)}
		/>
	);
}
