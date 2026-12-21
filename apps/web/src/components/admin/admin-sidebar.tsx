"use client";

import type { StaffQueues } from "@hype/contracts/staff-queues";
import { useSidebar } from "@hype/ui/components/sidebar/provider";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	ArrowLeftIcon,
	PanelLeftCloseIcon,
	PanelLeftOpenIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { type CSSProperties, useSyncExternalStore } from "react";

import { AdminNavGroup } from "@/components/admin/admin-nav-group";
import { IntentLink } from "@/components/site/intent-link";
import { LogoMark } from "@/components/site/logo";
import { FOCUS, ICON_BOX } from "@/components/site/nav-row";
import { RailNotifications } from "@/components/site/rail-notifications";
import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";
import { visibleAdminNavGroups } from "@/config/admin-nav";
import { activeAdminHref } from "@/config/admin-nav-active";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

const ROLE_LABEL: Record<string, string> = {
	admin: "Admin",
	mod: "Moderator",
	root: "Owner",
};

/** Query key of the staff queue counts; managers invalidate it after they clear an item. */
export const STAFF_QUEUES_KEY = ["admin", "queues"] as const;

/** How much is waiting in each staff queue (sidebar and console home). */
export function useStaffQueues() {
	return useQuery({
		queryFn: () => api.get<StaffQueues>("/api/admin/queues"),
		queryKey: STAFF_QUEUES_KEY,
		refetchInterval: livePoll(60_000),
		staleTime: 30_000,
	});
}

const noStore = () => () => undefined;
const MAC = /Mac|iPhone|iPad/;
/** Mac keyboards show the shortcut as Cmd; the server renders Ctrl. */
function useMacKeys() {
	return useSyncExternalStore(
		noStore,
		() => MAC.test(navigator.platform),
		() => false
	);
}

/** The foot's labels fade in with the last rows of the menu. */
const LATE = { "--i": 8 } as CSSProperties;

/** The foot's quieter rows, as the site rail's "Keep menu open". */
const FOOT_ROW = cn(
	"rail-row mb-1 h-10 text-[15px] text-muted-foreground hover:text-foreground",
	FOCUS
);

/** The account button's circle while the viewer or its chunk loads. */
function AccountLoading() {
	return (
		<LoadingPart label="Loading your account" loading>
			<div className="size-12 rounded-full" {...SKULLET_BLOCK} />
		</LoadingPart>
	);
}

// The account menu is the site rail's own, in its own chunk as there.
const UserMenu = dynamic(
	() => import("@/components/site/user-menu").then((m) => m.UserMenu),
	{ loading: AccountLoading }
);

/** The site rail's account row: account menu, then the bell (#742). */
function AccountRow() {
	const pathname = usePathname();
	const { data: me, isPending } = useMe();
	if (isPending) {
		return <AccountLoading />;
	}
	if (!me) {
		return null;
	}
	return (
		<div className="relative" data-rail-account="">
			<UserMenu me={me} variant="row" />
			<RailNotifications pathname={pathname} unread={me.unreadNotifications} />
		</div>
	);
}

/**
 * Keeps the rail open, or lets it close to its icons again: the site rail's
 * button (app-sidebar.tsx). The choice is the provider's open state, so it
 * is kept in the console's own cookie and Ctrl/Cmd+B flips it too.
 */
function KeepOpenButton() {
	const { open, toggleSidebar } = useSidebar();
	const mac = useMacKeys();
	const keys = mac ? "Cmd B" : "Ctrl B";
	const Icon = open ? PanelLeftCloseIcon : PanelLeftOpenIcon;
	const text = open ? "Collapse menu" : "Keep menu open";
	return (
		<button
			aria-keyshortcuts={mac ? "Meta+B" : "Control+B"}
			aria-label={text}
			className={FOOT_ROW}
			onClick={toggleSidebar}
			title={`${text} (${keys})`}
			type="button"
		>
			<span className={ICON_BOX}>
				<Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
			</span>
			<span className="rail-label" style={LATE}>
				{text}
				<span aria-hidden="true" className="ml-3 text-[13px] opacity-60">
					{keys}
				</span>
			</span>
		</button>
	);
}

/**
 * The staff console's navigation is the site's rail (app-sidebar.tsx,
 * src/rail.css): an icon column on the page's background that opens on
 * hover, keyboard focus or its "Keep menu open" button, with the same rows,
 * icons, current-section pill, trees and hover flyouts. Each staff section
 * is a row (admin-nav-group.tsx); the foot goes back to the site, keeps the
 * rail open and holds the account row. Below `md` the bottom tab bar
 * (admin-bottom-tabs.tsx) stands in for it.
 */
export function AdminSidebar({ role }: { role: string }) {
	const pathname = usePathname();
	const { isMobile, open } = useSidebar();
	const flags = useFlags();
	const groups = visibleAdminNavGroups(role, flags);
	const activeHref = activeAdminHref(pathname);
	const { data: queues } = useStaffQueues();

	if (isMobile) {
		return null;
	}

	return (
		<div className="rail-room hidden md:block">
			<div
				className="rail fixed inset-y-0 left-0 z-30 flex flex-col"
				data-kept-open={open || undefined}
				// The nav colour from Settings paints this column (src/navbar.css).
				data-navbar-surface="rail"
			>
				<div className="flex h-20 shrink-0 items-center">
					<IntentLink
						aria-label="Staff console"
						className="flex items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
						href="/admin"
					>
						<span className="grid size-12 shrink-0 place-items-center">
							<LogoMark className="size-11" small />
						</span>
						<span
							aria-hidden="true"
							className="rail-label grid gap-1 pr-2 pl-2.5"
						>
							<span className="font-black font-display text-[1.4rem] text-foreground uppercase leading-none">
								titan
							</span>
							<span className="font-bold font-display text-[11px] text-muted-foreground uppercase leading-none tracking-[0.1em]">
								Staff · {ROLE_LABEL[role] ?? role}
							</span>
						</span>
					</IntentLink>
				</div>
				{/* As in the site rail: the menu sits in the middle, `my-auto`
				    keeps its top reachable when a short window makes it scroll,
				    and `rail-scroll` fades the edge with more rows past it. */}
				<div className="rail-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
					<nav
						aria-label="Staff console"
						className="my-auto flex flex-col [[data-quiet]_&]:my-0"
					>
						<ul className="space-y-0.5">
							{groups.map((group, index) => (
								<AdminNavGroup
									activeHref={activeHref}
									group={group}
									index={index}
									key={group.title}
									pathname={pathname}
									queues={queues}
								/>
							))}
						</ul>
					</nav>
				</div>
				<div className="shrink-0 py-3">
					<IntentLink className={FOOT_ROW} href="/" title="Back to titan.tf">
						<span className={ICON_BOX}>
							<ArrowLeftIcon
								aria-hidden="true"
								className="size-5"
								strokeWidth={1.8}
							/>
						</span>
						<span className="rail-label" style={LATE}>
							Back to titan.tf
						</span>
					</IntentLink>
					<KeepOpenButton />
					<AccountRow />
				</div>
			</div>
		</div>
	);
}
