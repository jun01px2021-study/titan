"use client";

import { linkTargetProps, opensNewTab } from "@hype/contracts/own-site";
import { cn } from "@hype/ui/lib/utils";
import {
	ChevronDownIcon,
	CircleEllipsisIcon,
	ExternalLinkIcon,
	HouseIcon,
	SearchIcon,
	SlidersHorizontalIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";

import {
	FOCUS,
	ICON_BOX,
	label,
	type Mode,
	order,
	QuietCount,
	RowIcon,
} from "@/components/site/nav-row";
import { MAIN_TABS } from "@/config/main-tabs";
import {
	isActivePath,
	isInSection,
	isNavVisible,
	isOpenHref,
	moreNavGroups,
	type NavEntry,
} from "@/config/nav";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { openCustomise } from "@/hooks/use-nav-layout";
import { usePrimaryNav } from "@/hooks/use-primary-nav";
import { viewerOf } from "@/lib/staff-role";

import { CommandMenu } from "./command-menu";
import { FestiveNav, useOnFestiveRow } from "./festive-nav";
import { IntentLink } from "./intent-link";
import { Children, useGroup } from "./nav-children";
import { DrillButton, type DrillLevel, DrillStep } from "./nav-drill";
import { NavFlyout } from "./nav-flyout";
import { openTrail, pruneTree } from "./nav-flyout-model";
import { NewBadge } from "./new-badge";
import { OpenQueryWatch, useOpenQuery } from "./open-query";

/**
 * The closed rail has no room for the word "New": a dot on the row's icon,
 * which gives way to the word beside the label as the rail opens.
 */
const newDot = (item: NavEntry) =>
	!item.external && item.newBadge ? (
		<NewBadge
			className="rail-closed-only absolute -top-1 -right-1.5"
			id={item.newBadge}
			look="dot"
		/>
	) : undefined;

/** The word "New" after a row's label, while its section is new. */
const newWord = (item: NavEntry, rail: boolean) =>
	!item.external && item.newBadge ? (
		<NewBadge
			className={rail ? "rail-label ml-2.5" : "-ml-1.5"}
			id={item.newBadge}
		/>
	) : null;

/** The new-things count for screen readers; the badge on the icon is a picture. */
const spokenCount = (count: number) =>
	count > 0 ? (
		<span className="sr-only">
			, {count} new {count === 1 ? "item" : "items"}
		</span>
	) : null;

/** The outside-link icon, only on third-party addresses (ours stay in the tab). */
function OutsideMark({ href, rail }: { href: string; rail: boolean }) {
	return opensNewTab(href) ? (
		<ExternalLinkIcon
			aria-hidden="true"
			className={cn(
				"size-3.5 opacity-60",
				rail ? "rail-label ml-2" : "ml-auto"
			)}
		/>
	) : null;
}

/** A row's look: the rail's icon column or the phone drawer's pill. */
function rowClassFor(mode: Mode, small: boolean): string {
	if (mode === "rail") {
		return cn(
			"rail-row",
			FOCUS,
			small ? "h-9 text-[15px]" : "h-12 text-[19px] leading-6"
		);
	}
	return cn(
		"group flex items-center rounded-full transition-colors hover:bg-muted",
		FOCUS,
		small ? "gap-3.5 px-3 py-2 text-[15px]" : "gap-4 p-3 text-[19px] leading-6"
	);
}

function Row({
	count = 0,
	index,
	item,
	mode,
	onDrill,
	onNavigate,
	pathname,
	small = false,
	viewer,
}: {
	/** New things behind the row (your new items, #226): the badge on its icon. */
	count?: number;
	index: number;
	item: NavEntry;
	mode: Mode;
	/** The phone drawer: step into the row's pages. */
	onDrill?: (level: DrillLevel) => void;
	onNavigate?: () => void;
	pathname: string;
	small?: boolean;
	viewer: { role?: string | null } | null;
}) {
	const flags = useFlags();
	const group = useGroup(pathname);
	const search = useOpenQuery();
	const onFestiveRow = useOnFestiveRow(pathname);
	const rail = mode === "rail";
	const rowClass = rowClassFor(mode, small);
	const icon = (active: boolean) => {
		const glyph = (
			<RowIcon
				active={active}
				badge={count || undefined}
				icon={item.icon}
				mark={rail && !count ? newDot(item) : undefined}
				small={small}
			/>
		);
		return rail ? <span className={ICON_BOX}>{glyph}</span> : glyph;
	};
	if (item.external) {
		return (
			<li>
				<a
					className={rowClass}
					href={item.href}
					onClick={onNavigate}
					style={rail ? order(index) : undefined}
					title={item.title}
					{...linkTargetProps(item.href)}
				>
					{icon(false)}
					<span className={label(mode)}>{item.title}</span>
					<OutsideMark href={item.href} rail={rail} />
				</a>
			</li>
		);
	}
	// Palette-only pages (#1334) stay out of the rail and the drawer.
	const children = pruneTree(
		item.children ?? [],
		(child) => !child.paletteOnly && isNavVisible(child, viewer, flags)
	);
	const inSection = !onFestiveRow && isInSection(item, pathname, viewer, flags);
	const exact = pathname === item.href;
	// A row with pages under it (#893): in the rail a tree under it, open on
	// the open page's trail, and flyouts while it is shut; in the phone
	// drawer a chevron that steps into them.
	const pages = children.length > 0;
	const expanded = rail && pages && group.expanded(inSection);
	const link = (
		<IntentLink
			aria-current={exact ? "page" : undefined}
			className={cn(
				rowClass,
				inSection && "font-bold",
				inSection && !rail && "bg-muted",
				pages && (rail ? "rail-row-group" : "pr-14")
			)}
			data-active={inSection || undefined}
			href={item.href}
			onClick={onNavigate}
			style={rail ? order(index) : undefined}
			title={item.title}
		>
			{icon(inSection)}
			<span className={label(mode)}>{item.title}</span>
			<QuietCount count={count} rail={rail} />
			{spokenCount(count)}
			{newWord(item, rail)}
		</IntentLink>
	);
	if (!(pages && rail)) {
		return (
			<li className="relative">
				{link}
				{pages && onDrill ? (
					<DrillButton
						onClick={() =>
							onDrill({ href: item.href, items: children, title: item.title })
						}
						title={item.title}
					/>
				) : null}
			</li>
		);
	}
	return (
		<li>
			<NavFlyout
				expanded={expanded}
				href={item.href}
				items={children}
				onNavigate={onNavigate}
				onToggle={group.set}
				title={item.title}
			>
				{link}
			</NavFlyout>
			{expanded ? (
				<Children
					index={index}
					items={children}
					onNavigate={onNavigate}
					pathname={pathname}
					trail={openTrail(children, (href) =>
						isOpenHref(pathname, search, href)
					)}
				/>
			) : null}
		</li>
	);
}

/** Home's row: the feed signed in, the landing signed out. */
const HOME: NavEntry = { href: "/", icon: HouseIcon, title: "Home" };

/**
 * The site navigation: Home, Search, the main tabs (Community, Market), then
 * one short list of rows with no section names (#742). The bell sits beside
 * the account button (rail-account.tsx) and every other page lives in the
 * account menu ("Explore" signed out); "More" only shows while the catalog
 * still leaves pages for it. Its links are always in the document (hidden
 * while closed), so crawlers still reach every page.
 */
export function NavList({
	mode,
	onMoreChange,
	onNavigate,
}: {
	mode: Mode;
	/** The viewer opened or closed "More" in the rail. */
	onMoreChange?: (open: boolean) => void;
	onNavigate?: () => void;
}) {
	const pathname = usePathname();
	const { data: me } = useMe();
	const viewer = viewerOf(me);
	const flags = useFlags();
	const moreId = useId();

	const inMore = moreNavGroups.some((group) =>
		group.items.some(
			(item) =>
				!item.external &&
				(isActivePath(pathname, item.href) ||
					(item.children ?? []).some((c) => isActivePath(pathname, c.href)))
		)
	);
	const [toggled, setToggled] = useState<boolean | null>(null);
	const moreOpen = mode === "drawer" || (toggled ?? inMore);
	// In the player's own order, without the rows they hid (Customise).
	const nav = usePrimaryNav();
	const primary = nav.shown.flatMap((id) => nav.item(id) ?? []);
	const more = moreNavGroups
		.map((group) => ({
			...group,
			items: group.items.filter((item) => isNavVisible(item, viewer, flags)),
		}))
		.filter((group) => group.items.length > 0);
	// Home, Search and the main tabs come first, so the rows after them move on.
	const place = (index: number) => index + 2 + MAIN_TABS.length;
	// "More" and what it holds come in after the first-level rows.
	const after = place(primary.length);
	// The phone drawer's steps into a row's pages (#893); none at the top.
	const [steps, setSteps] = useState<DrillLevel[]>([]);
	const drill =
		mode === "drawer"
			? (level: DrillLevel) => setSteps((open) => [...open, level])
			: undefined;
	const step = steps.at(-1);
	if (drill && step) {
		return (
			<nav aria-label="Main" className="flex flex-col">
				<OpenQueryWatch />
				<DrillStep
					level={step}
					onBack={() => setSteps((open) => open.slice(0, -1))}
					onDrill={drill}
					onNavigate={onNavigate}
					pathname={pathname}
				/>
			</nav>
		);
	}

	// Home, then Search right under it, as on the phone bar (Jia Wei, 1 Dec
	// 2026, titan#545). The logo leads home too.
	const home = (
		<Row
			index={0}
			item={HOME}
			mode={mode}
			onNavigate={onNavigate}
			pathname={pathname}
			viewer={viewer}
		/>
	);
	// The rail's search is the ⌘K row; the drawer links to the search page,
	// like the Search tab of the phone bar.
	const search =
		mode === "rail" ? (
			<li style={order(1)}>
				<CommandMenu variant="rail" />
			</li>
		) : (
			<Row
				index={1}
				item={{ href: "/search", icon: SearchIcon, title: "Search" }}
				mode={mode}
				onNavigate={onNavigate}
				pathname={pathname}
				viewer={viewer}
			/>
		);

	return (
		<nav aria-label="Main" className="flex flex-col">
			<OpenQueryWatch />
			<ul className="space-y-0.5">
				{/* Secret Santa and the Advent calendar lead in season (#1334). */}
				<FestiveNav mode={mode} onNavigate={onNavigate} pathname={pathname} />
				{home}
				{search}
				{MAIN_TABS.map((tab, index) => (
					<Row
						index={index + 2}
						item={tab}
						key={tab.href}
						mode={mode}
						onDrill={drill}
						onNavigate={onNavigate}
						pathname={pathname}
						viewer={viewer}
					/>
				))}
				{primary.map((item, index) => (
					<Row
						count={item.href === "/inventory" ? me?.newItems : undefined}
						index={place(index)}
						item={item}
						key={item.href}
						mode={mode}
						onDrill={drill}
						onNavigate={onNavigate}
						pathname={pathname}
						viewer={viewer}
					/>
				))}
				{mode === "drawer" ? (
					<li>
						<button
							className={cn(
								"flex w-full items-center gap-4 rounded-full p-3 text-left text-[19px] text-muted-foreground leading-6 transition-colors hover:bg-muted",
								FOCUS
							)}
							onClick={() => {
								onNavigate?.();
								openCustomise();
							}}
							type="button"
						>
							<SlidersHorizontalIcon
								aria-hidden="true"
								className="size-6 shrink-0"
								strokeWidth={1.8}
							/>
							<span className="truncate">Customise menu</span>
						</button>
					</li>
				) : null}
				{mode === "rail" && more.length > 0 ? (
					<li>
						<button
							aria-controls={moreId}
							aria-expanded={moreOpen}
							className={cn(
								"rail-row h-12 text-[19px] leading-6",
								FOCUS,
								inMore && "font-bold"
							)}
							onClick={() => {
								setToggled(!moreOpen);
								onMoreChange?.(!moreOpen);
							}}
							style={order(after)}
							title="More"
							type="button"
						>
							<span className={ICON_BOX}>
								<RowIcon active={inMore} icon={CircleEllipsisIcon} />
							</span>
							<span className="rail-label flex items-center gap-2">
								More
								<ChevronDownIcon
									aria-hidden="true"
									className={cn(
										"size-4 text-muted-foreground transition-transform",
										moreOpen && "rotate-180"
									)}
								/>
							</span>
						</button>
					</li>
				) : null}
			</ul>
			<div className="pb-2" hidden={!moreOpen} id={moreId}>
				{more.map((group, groupIndex) => {
					const { items } = group;
					// One step per group, not per row: a long list must not trail in.
					const at = after + 1 + groupIndex;
					return (
						<section key={group.title}>
							{/* In the closed rail the heading keeps its room: the gap it
							    leaves is what sets the groups of icons apart. */}
							<h2
								className={cn(
									"pt-4 pb-1 font-bold font-display text-[13px] text-muted-foreground uppercase tracking-[0.1em]",
									mode === "rail" ? "rail-label px-3.5" : "px-4"
								)}
								style={mode === "rail" ? order(at) : undefined}
							>
								{group.title}
							</h2>
							<ul className="space-y-px">
								{items.map((item) => (
									<Row
										index={at}
										item={item}
										key={item.href}
										mode={mode}
										onDrill={drill}
										onNavigate={onNavigate}
										pathname={pathname}
										small
										viewer={viewer}
									/>
								))}
							</ul>
						</section>
					);
				})}
			</div>
		</nav>
	);
}
