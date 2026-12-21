import type { AdventState } from "@hype/contracts/advent";
import { frontLegend, nextLegend } from "@hype/contracts/legends-hunt";
import { NAV_LAYOUT_PATH, type NavLayouts } from "@hype/contracts/nav-layout";
import { ArrowRightIcon, RssIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps, ComponentType } from "react";

import { BirthdayBand } from "@/components/birthday/birthday-band";
import { MiniChat } from "@/components/chat/mini-chat";
import { Num } from "@/components/core/num";
import { OpenSection } from "@/components/core/open-section";
import type { HomeResponse } from "@/components/core/types";
import { HomeWidgetsProvider } from "@/components/home-widgets/home-widgets-provider";
import { HomePanelDrawer } from "@/components/home-widgets/widget-drawer";
import { IfWidgetShown } from "@/components/home-widgets/widget-gate";
import { WidgetInFlow } from "@/components/home-widgets/widget-list";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { SeasonalSeparator } from "@/components/seasonal/seasonal-separator";
import type { BrowserResponse } from "@/components/servers/types";
import { PageHeader } from "@/components/site/page-header";
import type { ActivityFeed } from "@/components/social/feed";
import { feedTab, TAB_SCOPE } from "@/components/social/feed-tabs";
import type { FeedPage, HomePanel } from "@/components/social/types";
import { AdventBand } from "@/components/xmas/advent/advent-band";
import { apiGet, apiGetOrNull } from "@/lib/api";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { getMe } from "@/lib/session";
import { SantaRailCard, TitleHoldersCard } from "./home-cards-lazy";
import { ChatSignInBlock, HomeRail } from "./home-rail";
import { LiveDot, liveTotals } from "./live-servers";

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
	try {
		return await fn();
	} catch {
		return null;
	}
}

/**
 * The timeline: public feed in the middle column, the player's widgets
 * (#927, components/home-widgets) and the community numbers in the right
 * column (from `xl`); below `xl` the header's Panel button opens that whole
 * column in a drawer (#760). `/` (signed in) and
 * `/activity` share it, both titled Home. Signed-out visitors of `/` get the
 * landing page instead (components/landing); `/activity` is their way to the feed.
 * `Feed` is ActivityFeed, or ActivityFeedChunk (./feed-chunk) on `/`, where
 * signed-out visitors get the landing and should not download the feed.
 */
export async function Timeline({
	Feed,
	tab,
	variant,
}: {
	Feed: ComponentType<ComponentProps<typeof ActivityFeed>>;
	/** `?tab=` of the address: the feed's tab to start with. */
	tab?: unknown;
	variant: "home" | "activity";
}) {
	const me = await getMe();
	const scope =
		TAB_SCOPE[feedTab(tab, { guild: undefined, signedIn: Boolean(me) })];
	const [home, initial, panel, servers, advent, hunt, layouts] =
		await Promise.all([
			apiGetOrNull<HomeResponse>("/api/core/home"),
			safe(() => apiGet<FeedPage>("/api/social/feed", { limit: 25, scope })),
			safe(() => apiGet<HomePanel>("/api/social/home")),
			safe(() => apiGet<BrowserResponse>("/api/servers")),
			safe(() => apiGet<AdventState>("/api/advent")),
			getLegendsHunt(),
			// The widget layout saved on the account (the sidebar's read, #849).
			me ? safe(() => apiGet<NavLayouts>(NAV_LAYOUT_PATH)) : null,
		]);
	// The request's clock, for the hunt strip's "wakes in".
	const nowMs = Date.now();
	const totals = liveTotals(servers);
	const seed = { advent, hunt, nowMs, panel, servers };
	// A legend awake or up next: the Legend Hunt card shows in the page flow.
	const fightDue = hunt
		? (frontLegend(hunt.legends) ?? nextLegend(hunt.legends)) !== null
		: false;

	// The right column, in the aside from `xl` and in the Panel drawer below.
	// The mini chat is in the aside only: a 440px chat does not fit the
	// half-height drawer; below `xl` the full chat page (/chat) is the way in.
	const chat = me ? <MiniChat /> : <ChatSignInBlock />;
	const rail = (roomy: boolean) => (
		<HomeRail
			announcements={variant}
			chat={roomy ? null : chat}
			home={home}
			roomy={roomy}
			seed={seed}
			signedIn={Boolean(me)}
		/>
	);

	const heading = (
		<PageHeader
			actions={
				<>
					<HomePanelDrawer className="xl:hidden">{rail(true)}</HomePanelDrawer>
					<a
						className="inline-flex items-center gap-1.5 self-center rounded-full px-3 py-1 font-semibold text-muted-foreground text-sm outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
						href="/api/social/rss/activity"
					>
						<RssIcon aria-hidden="true" className="size-4" /> RSS
					</a>
				</>
			}
			className="px-4 pb-3"
			title="Home"
		/>
	);

	return (
		<HomeWidgetsProvider initial={layouts?.home ?? null} signedIn={Boolean(me)}>
			<div className="flex md:px-2" data-quiet-narrow="">
				<div className="relative min-w-0 flex-1">
					{variant === "home" ? (
						// The string starts after the title, so no bulb hangs on "Home",
						// and hangs from the top of the window, above the page gap.
						<SeasonalSeparator
							className="left-48 hidden lg:block"
							drift={false}
							edge="top"
							pageTop
						/>
					) : null}
					{heading}
					{home?.viewer?.needsSetup ? (
						<Link
							className="group mx-4 mb-2 flex items-center justify-between gap-3 rounded-2xl bg-brand/10 px-4 py-3 outline-none transition-colors hover:bg-brand/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
							href={"/setup" as Route}
						>
							<span>
								<span className="block font-bold text-[15px]">
									Welcome to the new site
								</span>
								<span className="block text-muted-foreground text-sm">
									Take a quick tour of what changed and set up your profile.
								</span>
							</span>
							<span className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-text text-sm">
								Get started
								<ArrowRightIcon
									aria-hidden="true"
									className="size-4 transition-transform group-hover:translate-x-0.5"
								/>
							</span>
						</Link>
					) : null}
					{variant === "home" ? (
						<BirthdayBand
							birthdays={home?.birthdays}
							viewer={
								me && home?.viewer
									? {
											birthday: home.viewer.birthday,
											name: me.profile?.name || me.user.name,
											steamId: me.user.steamId,
										}
									: null
							}
						/>
					) : null}
					{/* The right column is hidden below xl: keep the major update's
				    banner or, while a legend is due, the Legend Hunt card, and the
				    advent calendar's row here.
				    The quiet look has no right column: they show on wide screens
				    too. Each one goes when the player hides its widget. */}
					<div className="mx-4 mb-2 space-y-2 xl:hidden" data-quiet-show="">
						{fightDue ? (
							<WidgetInFlow id="hunt" seed={seed} />
						) : (
							<IfWidgetShown id="hunt">
								<LegendsBanner hunt={hunt} nowMs={nowMs} />
							</IfWidgetShown>
						)}
						<IfWidgetShown id="advent">
							<AdventBand state={advent} />
						</IfWidgetShown>
					</div>
					{/* The right column is hidden below xl: keep its headline here,
				    while the server list is open. */}
					<OpenSection href="/servers">
						<Link
							className="mx-4 mb-1 flex items-center gap-2.5 rounded-full bg-muted/60 px-4 py-2.5 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset xl:hidden"
							// The quiet look has no right column: this line shows on wide screens too.
							data-quiet-flat=""
							data-quiet-show=""
							href="/servers"
						>
							<LiveDot />
							<span className="min-w-0 flex-1 truncate">
								<span className="font-bold">
									<Num value={totals.players} /> playing
								</span>{" "}
								<span className="text-muted-foreground">
									on <Num value={totals.servers} /> servers right now
								</span>
							</span>
							<ArrowRightIcon
								aria-hidden="true"
								className="size-4 text-muted-foreground"
							/>
						</Link>
					</OpenSection>
					{/* The right column's Secret Santa card, short, in the page flow
				    (the whole column is in the header's Panel drawer). */}
					<IfWidgetShown id="santa">
						<SantaRailCard className="mx-4 mb-2 xl:hidden" compact />
					</IfWidgetShown>
					{/* The right column's title holders, short, in the page flow. */}
					<IfWidgetShown id="titles">
						<TitleHoldersCard className="mx-4 mb-2 xl:hidden" compact />
					</IfWidgetShown>
					<Feed
						initial={initial ?? undefined}
						initialScope={scope}
						showComposer
						showScope
					/>
				</div>
				<aside
					className="hidden w-[380px] shrink-0 xl:block"
					data-side-panel=""
				>
					<div className="sticky top-(--page-top) max-h-[calc(100svh-var(--page-top))] overflow-y-auto overscroll-contain pr-1.5 pl-5 [scrollbar-gutter:stable]">
						{rail(false)}
					</div>
				</aside>
			</div>
		</HomeWidgetsProvider>
	);
}
