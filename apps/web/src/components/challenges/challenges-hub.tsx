"use client";

import { bannerImage } from "@hype/contracts/challenges";
import { searchWords } from "@hype/contracts/search-words";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TicketIcon, TicketXIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { CHALLENGES_HUB_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { EventCodeDialog, NoEventCodeDialog } from "./event-code-dialog";
import { ChallengesFaq } from "./faq";
import {
	ActionCard,
	BucketGrid,
	isSetTab,
	LeaderboardSetPanel,
	type OpenCategory,
	SET_TABS,
	SetTabsSearch,
	TABS,
	type TabValue,
} from "./hub-parts";
import { searchHub, setsIn } from "./hub-search";
import {
	LeaderboardDialog,
	type LeaderboardTarget,
} from "./leaderboard-dialog";
import { type SetActions, SetPanel } from "./set-panel";
import type { ActivationResult, Hub } from "./types";
import { errorMessage } from "./utils";

const TAB_LABELS: Record<TabValue, string> = {
	completed: "Completed",
	events: "Events",
	expired: "Expired",
	faq: "FAQ",
	leaderboard: "Leaderboard",
	live: "Live",
};

/** Changes some params of the address bar in place (no server round trip). */
function replaceParams(changes: Readonly<Record<string, string | null>>) {
	const url = new URL(window.location.href);
	for (const [key, value] of Object.entries(changes)) {
		if (value) {
			url.searchParams.set(key, value);
		} else {
			url.searchParams.delete(key);
		}
	}
	window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

/**
 * Challenge hub tabs. Live sets start on their own (event sets once their
 * code is redeemed), so there is nothing to accept or disable here. The tab
 * (`?tab=`) and the open group (`?group=`) live in the URL, so a reload,
 * Back and Forward keep them. `query` (`?q=`) keeps the sets whose name,
 * group, description, host or unlocked challenges hold every word.
 */
export function ChallengesHub({
	initial,
	initialCode,
	query = "",
}: {
	initial: Hub;
	initialCode?: string;
	query?: string;
}) {
	const queryClient = useQueryClient();
	const hub = useQuery({
		initialData: initial,
		queryFn: () => api.get<Hub>("/api/challenges/hub"),
		queryKey: CHALLENGES_HUB_KEY,
		// Servers sync progress once per minute; live hints bring it sooner.
		refetchInterval: livePoll(60_000),
	});
	const { data } = hub;
	const params = useSearchParams();
	const tab = TABS.find((t) => t === params.get("tab")) ?? "live";
	const group = params.get("group");
	const open: OpenCategory | null =
		group && isSetTab(tab) ? { bucket: tab, categoryId: group } : null;
	const setTab = (next: TabValue) =>
		replaceParams({ group: null, tab: next === "live" ? null : next });
	const setOpen = (next: OpenCategory | null) =>
		replaceParams({ group: next?.categoryId ?? null });
	const [leaderboard, setLeaderboard] = useState<LeaderboardTarget | null>(
		null
	);
	const [codeOpen, setCodeOpen] = useState(false);
	const [noCodeOpen, setNoCodeOpen] = useState(false);

	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: CHALLENGES_HUB_KEY });

	const redeem = useMutation({
		mutationFn: (code: string) =>
			api.post<ActivationResult>("/api/challenges/redeem", { code }),
		onError: (error) => toast.error(errorMessage(error)),
		// A code from the address bar is used once: a reload does not redeem it again.
		onSettled: () => replaceParams({ code: null }),
		onSuccess: async (result) => {
			setCodeOpen(false);
			toast.success("Event code redeemed", {
				description: `${result.setName} is live. Good luck!`,
			});
			replaceParams({ group: null, tab: null });
			await refresh();
		},
	});

	// Legacy /challenges?code=XYZ auto-redeems the event code once.
	const redeemedFromUrl = useRef(false);
	useEffect(() => {
		if (initialCode && !redeemedFromUrl.current) {
			redeemedFromUrl.current = true;
			redeem.mutate(initialCode);
		}
	}, [initialCode, redeem]);

	const actions: SetActions = {
		onLeaderboard: (type, id) => setLeaderboard({ id, type }),
	};

	const words = searchWords(query);
	const shown = useMemo(() => searchHub(data, query), [data, query]);
	const openCategory = useMemo(
		() => shown.categories.find((c) => c.id === group) ?? null,
		[shown.categories, group]
	);
	const openSets =
		openCategory && open ? setsIn(openCategory, open.bucket) : [];
	const openImage = openCategory ? bannerImage(openCategory.banner) : null;
	const panelBucket =
		open && open.bucket !== "leaderboard" ? open.bucket : "live";

	return (
		<>
			<Tabs onValueChange={(v) => setTab(v as TabValue)} value={tab}>
				<div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
					<TabsList variant="line">
						{TABS.map((t) => (
							<TabsTrigger key={t} value={t}>
								{TAB_LABELS[t]}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
				<div className="pt-4">
					<SetTabsSearch hub={shown} query={query} tab={tab}>
						{SET_TABS.map((bucket) => (
							<TabsContent key={bucket} value={bucket}>
								<BucketGrid
									bucket={bucket}
									extra={
										bucket === "live" ? (
											<ActionCard
												icon={<TicketIcon className="size-8" />}
												label="I have an event code!"
												onClick={() => setCodeOpen(true)}
											/>
										) : undefined
									}
									hub={shown}
									onOpen={setOpen}
									words={words}
								/>
							</TabsContent>
						))}
					</SetTabsSearch>
					<TabsContent value="events">
						<div className="grid gap-3 sm:grid-cols-2">
							<ActionCard
								icon={<TicketIcon className="size-8" />}
								label="I have an event code!"
								onClick={() => setCodeOpen(true)}
							/>
							<ActionCard
								icon={<TicketXIcon className="size-8" />}
								label="I do not have an event code"
								onClick={() => setNoCodeOpen(true)}
							/>
						</div>
					</TabsContent>
					<TabsContent value="faq">
						<ChallengesFaq />
					</TabsContent>
				</div>
			</Tabs>
			<p className="pt-6 text-center text-muted-foreground text-xs">
				Live campaigns count on their own while you play. Type{" "}
				<span className="font-mono">!campaign</span> in-game to see them.
			</p>

			<Dialog
				onOpenChange={(isOpen) => {
					if (!isOpen) {
						setOpen(null);
					}
				}}
				open={open !== null && openCategory !== null}
			>
				<DialogContent className="sm:max-w-3xl">
					<DialogHeader>
						<DialogTitle>{openCategory?.name}</DialogTitle>
						<DialogDescription className="whitespace-pre-line">
							{openCategory?.description}
						</DialogDescription>
					</DialogHeader>
					{openImage ? <GroupArt key={openImage} src={openImage} /> : null}
					{open?.bucket === "live" && openSets.length > 0 ? (
						<p className="text-muted-foreground text-xs">
							The map, class and mode rules of each step are on{" "}
							<Link className="underline" href={"/contracts/campaign" as Route}>
								Contracts
							</Link>
							.
						</p>
					) : null}
					<div className="space-y-2">
						{openSets.length === 0 ? (
							<p className="text-muted-foreground text-sm">
								Nothing left in this group.
							</p>
						) : null}
						{open?.bucket === "leaderboard"
							? openSets.map((set) => (
									<LeaderboardSetPanel
										key={set.id}
										onLeaderboard={actions.onLeaderboard}
										set={set}
										words={words}
									/>
								))
							: openSets.map((set) => (
									<SetPanel
										actions={actions}
										bucket={panelBucket}
										key={set.id}
										set={set}
										words={words}
									/>
								))}
					</div>
					<Button onClick={() => setOpen(null)} variant="outline">
						Close
					</Button>
				</DialogContent>
			</Dialog>

			<LeaderboardDialog
				onClose={() => setLeaderboard(null)}
				target={leaderboard}
			/>
			<EventCodeDialog
				onOpenChange={setCodeOpen}
				onRedeem={(code) => redeem.mutate(code)}
				open={codeOpen}
				pending={redeem.isPending}
			/>
			<NoEventCodeDialog onOpenChange={setNoCodeOpen} open={noCodeOpen} />
		</>
	);
}

/** The group's art across the top of its drawer; hidden when it fails to load. */
function GroupArt({ src }: { src: string }) {
	const [broken, setBroken] = useState(false);
	if (broken) {
		return null;
	}
	return (
		// biome-ignore lint/performance/noImgElement: legacy banners live on many hosts
		// biome-ignore lint/correctness/useImageSize: sized by the drawer
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event (hides broken art), not a user interaction
		<img
			alt=""
			className="h-24 w-full rounded-lg bg-muted object-cover sm:h-36"
			decoding="async"
			onError={() => setBroken(true)}
			src={src}
		/>
	);
}
