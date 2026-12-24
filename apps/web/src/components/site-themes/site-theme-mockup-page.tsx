"use client";

import "@/components/commerce/front/shop-front.css";

import type { ShopFront } from "@hype/contracts/shop-front";
import { Button } from "@hype/ui/components/button";
import { Card, CardContent } from "@hype/ui/components/card";
import { Progress } from "@hype/ui/components/progress";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	BellIcon,
	HouseIcon,
	type LucideIcon,
	MenuIcon,
	PlusIcon,
	SearchIcon,
	ShoppingCartIcon,
	ZapIcon,
} from "lucide-react";

import { FrontTile } from "@/components/commerce/front/front-tile";
import type { ShopItem } from "@/components/commerce/types";
import { LogoMark } from "@/components/site/logo";
import { ICON_BOX, order, RowIcon } from "@/components/site/nav-row";
import { linkClassFor, rowClassFor } from "@/components/site/nav-row-parts";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import {
	PHONE_BAR_ITEM,
	PhoneBar,
	PhoneBarFace,
	PhoneBarIcon,
} from "@/components/site/phone-bar";
import { RailPlay } from "@/components/site/rail-play";
import { SHELL_MEASURES, ShellColumn } from "@/components/site/shell-column";
import { SectionTitle } from "@/components/supply/section-title";
import { useMe } from "@/hooks/use-me";
import { useNavPlaces } from "@/hooks/use-nav-places";
import { api } from "@/lib/api-client";

/** The page of the site the mock-up is. */
const PAGE = "/shop";
const TILES = 8;
const FRESH_MS = 300_000;
/** What a signed-out viewer's level bar shows. */
const EXAMPLE = { level: 12, levelProgress: 0.6 };

const nothing = () => undefined;

/** Deals, new and popular items, each once. */
function tilesOf(front: ShopFront | undefined): ShopItem[] {
	const all: ShopItem[] = front
		? [...(front.deals?.items ?? []), ...front.newItems, ...front.popular]
		: [];
	return [...new Map(all.map((item) => [item.id, item])).values()].slice(
		0,
		TILES
	);
}

function MenuRow({
	icon,
	index,
	open = false,
	title,
}: {
	icon: LucideIcon;
	index: number;
	open?: boolean;
	title: string;
}) {
	return (
		<li
			className={cn(
				rowClassFor("rail", false),
				linkClassFor(true, open, false)
			)}
			data-active={open || undefined}
			style={order(index)}
		>
			<span className={ICON_BOX}>
				<RowIcon active={open} icon={icon} />
			</span>
			<span className="rail-label">{title}</span>
		</li>
	);
}

/** The sidebar, open, with the viewer's own rows (app-sidebar.tsx). */
function Menu() {
	const rows = useNavPlaces().rows("main");
	return (
		<div className="rail-room hidden md:block">
			<div
				className="rail fixed inset-y-0 left-0 z-30 flex flex-col"
				data-kept-open=""
				data-navbar-surface="rail"
			>
				<div className="flex h-20 shrink-0 items-center">
					<span className="grid size-12 shrink-0 place-items-center">
						<LogoMark className="size-11" small />
					</span>
					<span className="rail-label pr-2 pl-2.5 font-black font-display text-[1.4rem] text-foreground uppercase leading-none">
						Titan
					</span>
				</div>
				<ul className="min-h-0 flex-1 overflow-hidden">
					<MenuRow icon={HouseIcon} index={0} title="Home" />
					<MenuRow icon={SearchIcon} index={1} title="Search" />
					{rows.map(({ entry, id }, index) => (
						<MenuRow
							icon={entry.icon}
							index={index + 2}
							key={id}
							open={entry.href === PAGE}
							title={entry.title}
						/>
					))}
				</ul>
				<div className="shrink-0 py-3">
					<RailPlay />
				</div>
			</div>
		</div>
	);
}

const Slot = ({ icon }: { icon: LucideIcon }) => (
	<span className={PHONE_BAR_ITEM}>
		<PhoneBarFace>
			<PhoneBarIcon icon={icon} />
		</PhoneBarFace>
	</span>
);

/** The phone's bar with its raised Servers button (bottom-tabs.tsx). */
function Bar() {
	return (
		<PhoneBar label="Main">
			<Slot icon={HouseIcon} />
			<Slot icon={SearchIcon} />
			<span className="w-[4.75rem] shrink-0" />
			<Slot icon={BellIcon} />
			<Slot icon={MenuIcon} />
			<span className="absolute top-0 left-1/2 grid size-[3.75rem] -translate-x-1/2 -translate-y-[38%] place-items-center rounded-full bg-foreground text-background shadow-[0_8px_20px_-6px_rgb(0_0_0/0.45)]">
				<ZapIcon className="size-7" strokeWidth={2} />
			</span>
		</PhoneBar>
	);
}

/** The viewer's level, on the site's card and progress bar. */
function Level() {
	const { level, levelProgress = 0 } = useMe().data ?? EXAMPLE;
	const percent = Math.round(Math.min(1, Math.max(0, levelProgress)) * 100);
	return (
		<Card size="sm">
			<CardContent className="space-y-2">
				<p className="flex justify-between gap-2">
					<span className="font-semibold">Level {level}</span>
					<span className="text-muted-foreground tabular-nums">{percent}%</span>
				</p>
				<Progress aria-label="Level progress" value={percent} />
			</CardContent>
		</Card>
	);
}

/**
 * The Shop, made of the site's own parts, for the preview of a site theme
 * (#1891). It is only looked at: PreviewFrame makes all of it inert.
 */
export function SiteThemeMockupPage() {
	const { data: front } = useQuery({
		queryFn: () => api.get<ShopFront>("/api/commerce/shop/front"),
		queryKey: ["commerce", "shop", "front"],
		staleTime: FRESH_MS,
	});
	return (
		<div
			className={cn(
				// Nobody scrolls in it, and a phone shows no scrollbars.
				"[&_*]:[scrollbar-width:none]",
				"flex h-dvh w-full overflow-hidden [--page-side:0.5rem] [--page-top:1.5rem] md:[--page-side:1rem] md:[--page-top:2.5rem]",
				SHELL_MEASURES
			)}
		>
			<Menu />
			<div className="relative flex min-w-0 flex-1 flex-col" data-shell="">
				<ShellColumn>
					<PageContainer>
						<PageHeader
							actions={
								<>
									<Button variant="outline">
										<ShoppingCartIcon />
										Cart
									</Button>
									<Button>
										<PlusIcon />
										Add credits
									</Button>
								</>
							}
							path={PAGE}
							title="Shop"
						/>
						<div className="flex flex-col gap-6">
							{/* A phone's preview is low: the items come first there. */}
							<div className="max-md:order-last">
								<Level />
							</div>
							<section className="space-y-3">
								<SectionTitle id="mockup-new" title="New" />
								<div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
									{tilesOf(front).map((item) => (
										<FrontTile item={item} key={item.id} onInspect={nothing} />
									))}
								</div>
							</section>
						</div>
					</PageContainer>
				</ShellColumn>
			</div>
			<Bar />
		</div>
	);
}
