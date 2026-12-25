"use client";

import type { StaffQueueKey, StaffQueues } from "@hype/contracts/staff-queues";
import {
	SERVER_ORDERS_PATH,
	TITANIUM_REQUESTS_PATH,
} from "@hype/contracts/support-sections";
import { cn } from "@hype/ui/lib/utils";
import {
	ArrowRightIcon,
	CalendarIcon,
	CircleCheckIcon,
	FlagIcon,
	GavelIcon,
	GemIcon,
	HandshakeIcon,
	ImageIcon,
	type LucideIcon,
	MapIcon,
	MessagesSquareIcon,
	PenLineIcon,
	ScaleIcon,
	ShoppingCartIcon,
	SmileIcon,
	SwordIcon,
	SwordsIcon,
	TicketIcon,
	VoteIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Num } from "@/components/core/num";
import { WAITING_VOTES_HREF } from "@/components/servers/admin/balance/balance-links";
import { SkeletonOf } from "@/components/site/skullet";
import { canUse } from "@/config/admin-access";
import { WORKSHOP_REVIEW_PAGES } from "@/config/admin-tab-pages";
import { useMe } from "@/hooks/use-me";

import { useStaffQueues } from "./admin-sidebar";
import { WORKSHOP_REVIEWS_NAV_ITEM } from "./workshop-reviews/workshop-reviews-nav";

interface Queue {
	/** What one waiting item is, for the count line. */
	empty: string;
	href: Route;
	icon: LucideIcon;
	key: StaffQueueKey;
	title: string;
	waiting: (n: number) => string;
}

const QUEUES: Queue[] = [
	{
		empty: "No open tickets",
		href: "/admin/support/tickets",
		icon: TicketIcon,
		key: "tickets",
		title: "Tickets",
		waiting: (n) => (n === 1 ? "ticket needs a reply" : "tickets need a reply"),
	},
	{
		empty: "No open reports",
		href: "/admin/reports" as Route,
		icon: FlagIcon,
		key: "reports",
		title: "Reports",
		waiting: (n) => (n === 1 ? "report needs a reply" : "reports need a reply"),
	},
	{
		empty: "No events to review",
		href: "/admin/events",
		icon: CalendarIcon,
		key: "events",
		title: "Player events",
		waiting: (n) => (n === 1 ? "event to review" : "events to review"),
	},
	{
		empty: "No screenshots to review",
		href: "/admin/gallery" as Route,
		icon: ImageIcon,
		key: "gallerySubmissions",
		title: "Screenshots",
		waiting: (n) =>
			n === 1 ? "screenshot to review" : "screenshots to review",
	},
	{
		empty: "No emotes to approve",
		href: "/emotes",
		icon: SmileIcon,
		key: "emotes",
		title: "Emotes",
		waiting: (n) => (n === 1 ? "emote to approve" : "emotes to approve"),
	},
	{
		empty: "No open requests",
		href: "/admin/servers/maps",
		icon: MapIcon,
		key: "mapRequests",
		title: "Map requests",
		waiting: (n) => (n === 1 ? "request to answer" : "requests to answer"),
	},
	{
		empty: "No open orders",
		href: SERVER_ORDERS_PATH as Route,
		icon: ShoppingCartIcon,
		key: "serverOrders",
		title: "Server orders",
		waiting: (n) => (n === 1 ? "order needs a reply" : "orders need a reply"),
	},
	{
		empty: "No open requests",
		href: TITANIUM_REQUESTS_PATH as Route,
		icon: GemIcon,
		key: "titaniumRequests",
		title: "Titanium requests",
		waiting: (n) =>
			n === 1 ? "request needs a reply" : "requests need a reply",
	},
	{
		empty: "No missions to review",
		href: "/admin/mission-submissions" as Route,
		icon: SwordsIcon,
		key: "missionSubmissions",
		title: "Mission reviews",
		waiting: (n) => (n === 1 ? "mission to review" : "missions to review"),
	},
	{
		empty: "No weapon votes to decide",
		href: WAITING_VOTES_HREF,
		icon: SwordIcon,
		key: "balanceSuggestions",
		title: "Weapon votes",
		waiting: (n) =>
			n === 1 ? "weapon change to decide" : "weapon changes to decide",
	},
	{
		empty: "No appeals to answer",
		href: "/admin/ban-appeals" as Route,
		icon: GavelIcon,
		key: "banAppeals",
		title: "Ban appeals",
		waiting: (n) => (n === 1 ? "appeal to answer" : "appeals to answer"),
	},
	{
		empty: "No appeals to answer",
		href: "/admin/trade-bans" as Route,
		icon: HandshakeIcon,
		key: "tradeBanAppeals",
		title: "Trade ban appeals",
		waiting: (n) => (n === 1 ? "appeal to answer" : "appeals to answer"),
	},
	{
		empty: "No votes waiting on you",
		href: "/admin/ban-reviews",
		icon: ScaleIcon,
		key: "banReviews",
		title: "Ban votes",
		waiting: (n) => (n === 1 ? "case needs your vote" : "cases need your vote"),
	},
	{
		empty: "No votes waiting on you",
		href: WORKSHOP_REVIEWS_NAV_ITEM.href,
		icon: VoteIcon,
		key: "workshopReviews",
		title: "Workshop votes",
		waiting: (n) =>
			n === 1 ? "submission needs your vote" : "submissions need your vote",
	},
	{
		empty: "No posts to review",
		href: "/admin/writers" as Route,
		icon: PenLineIcon,
		key: "writerPosts",
		title: "Writer posts",
		waiting: (n) => (n === 1 ? "post to review" : "posts to review"),
	},
	{
		empty: "No votes to review",
		href: WORKSHOP_REVIEW_PAGES.votes.path as Route,
		icon: MessagesSquareIcon,
		key: "communityVotes",
		title: "Community votes",
		waiting: (n) => (n === 1 ? "vote to review" : "votes to review"),
	},
];

/** Layout only, never shown: two busy queues and three quiet ones. */
const SAMPLE_QUEUES: StaffQueues = {
	balanceSuggestions: 0,
	banAppeals: 0,
	banReviews: 0,
	communityVotes: 0,
	emotes: 0,
	events: 0,
	gallerySubmissions: null,
	mapRequests: 4,
	missionSubmissions: 0,
	reports: 0,
	serverOrders: 0,
	tickets: 12,
	titaniumRequests: 0,
	tradeBanAppeals: 0,
	workshopReviews: 0,
	writerPosts: 0,
};

/**
 * "Waiting for staff": one tile per review queue, on the console home. A queue
 * with work is filled with the attention tone and shows its number large; an
 * empty one is quiet. Each tile opens its manager.
 */
export function QueueTiles() {
	const { data, isError } = useStaffQueues();
	if (isError) {
		return (
			<p className="rounded-xl bg-card p-4 text-muted-foreground text-sm">
				The queue counts could not be loaded. The managers still work.
			</p>
		);
	}
	return (
		<SkeletonOf data={data} label="Loading the queues" sample={SAMPLE_QUEUES}>
			{(counts) => <Tiles counts={counts} />}
		</SkeletonOf>
	);
}

/** One tile per queue, and a quiet line when nothing waits. */
function Tiles({ counts }: { counts: StaffQueues }) {
	const { data: me } = useMe();
	const gallery = canUse(me, "gallery");
	// A queue without a count is not set up on this server, and one the owner
	// closed to the viewer's role (#498) can't be opened: no tile.
	const queues = QUEUES.flatMap((q) => {
		const n = counts[q.key];
		const closed = q.key === "gallerySubmissions" && !gallery;
		return n === null || closed ? [] : [{ ...q, n }];
	});
	const total = queues.reduce((sum, q) => sum + q.n, 0);
	return (
		<div className="space-y-3">
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
				{queues.map((q) => {
					const { n } = q;
					const busy = n > 0;
					return (
						<Link
							className={cn(
								"group/tile flex min-h-[104px] flex-col justify-between rounded-xl p-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
								busy
									? "bg-warning/15 hover:bg-warning/22"
									: "bg-card hover:bg-tint-strong"
							)}
							href={q.href}
							key={q.key}
						>
							<span className="flex items-center justify-between gap-2 text-sm">
								<span className="flex items-center gap-2 font-medium">
									<q.icon
										aria-hidden
										className={cn(
											"size-4",
											busy ? "text-warning" : "text-muted-foreground"
										)}
									/>
									{q.title}
								</span>
								<ArrowRightIcon
									aria-hidden
									className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover/tile:opacity-100 group-focus-visible/tile:opacity-100"
								/>
							</span>
							{busy ? (
								<span className="items-baseline-last flex gap-2">
									<span className="font-display font-extrabold text-4xl text-warning tabular-nums leading-none">
										<Num value={n} />
									</span>
									<span className="text-sm">{q.waiting(n)}</span>
								</span>
							) : (
								<span className="text-muted-foreground text-sm">{q.empty}</span>
							)}
						</Link>
					);
				})}
			</div>
			{total === 0 ? (
				<p className="flex items-center gap-2 text-muted-foreground text-sm">
					<CircleCheckIcon aria-hidden className="size-4 text-success" />
					Nothing is waiting for staff right now.
				</p>
			) : null}
		</div>
	);
}
