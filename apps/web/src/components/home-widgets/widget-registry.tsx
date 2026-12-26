"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

import { useT } from "@/i18n/provider";
import { HOME_WIDGET_TITLES, type HomeWidgetId } from "@/lib/home-widgets";

import { useHomeWidgets } from "./home-widgets-provider";
import { WidgetCard, WidgetLoading } from "./widget-card";
import { ChatWidget } from "./widgets/chat";
import { NewsWidget } from "./widgets/news";
import { ServersWidget } from "./widgets/servers";

/*
 * Every widget of the home page's right panel by id. The mini chat (#1334)
 * draws in the first HTML as it did above the widgets. Servers, news and the
 * advent calendar start from what the page read on the server, so they render
 * in the first HTML (the calendar's code is a chunk of its own, with no bars:
 * it draws nothing out of season); the others read their own data in
 * the browser, each in a chunk of its own (`/` is first-load JS for everyone,
 * bundle budget), with grey bars in the widget's frame until it is in. The map
 * of the week is drawn from the page's copy in a chunk of its own. The
 * Legend Hunt starts from the page's copy too, but draws in the browser: its
 * fight reads the browser's clock and zone.
 * Quick access (#2049) is for players who are signed in: signed out it draws
 * nothing and its chunk is not loaded.
 * Secret Santa draws nothing until its round is in (as before), so no bars.
 */

/** As tall as the community contract card, so nothing moves when it is in. */
const COMMUNITY_LOADING_ROWS = 4;

/** The widget's frame with grey bars while its chunk and data load. */
const loadingOf = (id: HomeWidgetId, rows?: number) =>
	function WidgetChunkLoading() {
		const t = useT();
		return (
			<WidgetCard title={t(HOME_WIDGET_TITLES[id])}>
				<WidgetLoading rows={rows} />
			</WidgetCard>
		);
	};

const Quick = dynamic(
	() => import("./widgets/quick").then((m) => m.QuickWidget),
	{ loading: loadingOf("quick", 3), ssr: false }
);

function QuickSlot() {
	return useHomeWidgets().signedIn ? <Quick /> : null;
}

export const HOME_WIDGET_VIEWS: Record<HomeWidgetId, ComponentType> = {
	advent: dynamic(() => import("./widgets/advent").then((m) => m.AdventWidget)),
	chat: ChatWidget,
	community: dynamic(
		() => import("./widgets/community").then((m) => m.CommunityContractWidget),
		{
			loading: loadingOf("community", COMMUNITY_LOADING_ROWS),
			ssr: false,
		}
	),
	drops: dynamic(() => import("./widgets/drops").then((m) => m.DropsWidget), {
		loading: loadingOf("drops"),
		ssr: false,
	}),
	events: dynamic(
		() => import("./widgets/events").then((m) => m.EventsWidget),
		{
			loading: loadingOf("events"),
			ssr: false,
		}
	),
	farm: dynamic(() => import("./widgets/farm").then((m) => m.FarmWidget), {
		loading: loadingOf("farm"),
		ssr: false,
	}),
	friends: dynamic(
		() => import("./widgets/friends").then((m) => m.FriendsWidget),
		{
			loading: loadingOf("friends"),
			ssr: false,
		}
	),
	guild: dynamic(() => import("./widgets/guild").then((m) => m.GuildWidget), {
		loading: loadingOf("guild"),
		ssr: false,
	}),
	hunt: dynamic(() => import("./widgets/hunt").then((m) => m.HuntWidget), {
		loading: loadingOf("hunt"),
		ssr: false,
	}),
	mapweek: dynamic(() =>
		import("./widgets/map-week").then((m) => m.MapWeekWidget)
	),
	news: NewsWidget,
	quick: QuickSlot,
	renown: dynamic(
		() => import("./widgets/renown").then((m) => m.RenownWidget),
		{
			loading: loadingOf("renown"),
			ssr: false,
		}
	),
	santa: dynamic(() => import("./widgets/santa").then((m) => m.SantaWidget), {
		ssr: false,
	}),
	season: dynamic(
		() => import("./widgets/season").then((m) => m.SeasonWidget),
		{
			loading: loadingOf("season"),
			ssr: false,
		}
	),
	servers: ServersWidget,
	supply: dynamic(
		() => import("./widgets/supply").then((m) => m.SupplyWidget),
		{
			loading: loadingOf("supply"),
			ssr: false,
		}
	),
	titles: dynamic(
		() => import("./widgets/titles").then((m) => m.TitlesWidget),
		{
			loading: loadingOf("titles"),
			ssr: false,
		}
	),
	tracked: dynamic(
		() => import("./widgets/tracked").then((m) => m.TrackedWidget),
		{
			loading: loadingOf("tracked"),
			ssr: false,
		}
	),
};
