"use client";

import type {
	AdventCalendarView,
	AdventDoor,
	AdventOpenResult,
	AdventState,
	AdventViewer,
} from "@hype/contracts/advent";
import { ADVENT_REFRESH_SECONDS } from "@hype/contracts/advent-rules";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useInvalidateInventory } from "@/components/inventory/hooks";
import { QueryError } from "@/components/site/query-state";
import { announce, moveFocus, scrollBehavior } from "@/lib/a11y";
import { ApiError, api } from "@/lib/api-client";
import { NEWS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { warmGift3D } from "../gift-3d/gift-3d";
import { ADVENT_QUERY_KEY, fetchAdvent } from "./advent-query";
import { Collected, TodayBar } from "./collected";
import { lateReady, rewardListText } from "./copy";
import { DoorPanel } from "./door-panel";
import { RevealCard, type Revealed } from "./reveal";
import { lastShownDay, NextDoor, RulesPanel } from "./rules-panel";
import { AdventScene } from "./scene";

/** Ask again while play time can still change what the viewer may open. */
function waitingForPlay(state: AdventState | undefined): boolean {
	const calendar = state?.calendar;
	const viewer = state?.viewer;
	if (!(calendar && viewer) || viewer.banned || calendar.phase !== "open") {
		return false;
	}
	const digging = calendar.snow?.open ?? false;
	return calendar.doors.some(
		(d) =>
			d.state === "today" ||
			d.state === "late" ||
			(digging && d.state === "snowed")
	);
}

/** Centre a door of the scene in its sideways-scrolling frame (phones). */
function centreDoor(frame: HTMLElement | null, day: number | null) {
	const target = frame?.querySelector<HTMLElement>(`[data-day="${day}"]`);
	if (frame && target && frame.scrollWidth > frame.clientWidth) {
		frame.scrollLeft =
			target.offsetLeft - frame.clientWidth / 2 + target.offsetWidth / 2;
	}
}

/** The door to show first: today's, else the first opened one, else door 1. */
const firstDoor = (doors: readonly AdventDoor[], today: number | null) =>
	today ?? doors.find((d) => d.state === "opened")?.day ?? 1;

/** The page for one calendar: scene, door panel, countdown, rules, collected. */
function AdventView({
	calendar,
	viewer,
	onDue,
}: {
	calendar: AdventCalendarView;
	viewer: AdventViewer | null;
	/** The countdown reached zero: ask the server for the new day. */
	onDue: () => void;
}) {
	const queryClient = useQueryClient();
	const invalidate = useInvalidateInventory();
	const frame = useRef<HTMLDivElement>(null);
	const [picked, setPicked] = useState<number | null>(null);
	const [revealed, setRevealed] = useState<Revealed | null>(null);
	const [landed, setLanded] = useState<number | null>(null);
	const open = useMutation({
		mutationFn: (day: number) =>
			api.post<AdventOpenResult>(`/api/advent/doors/${day}/open`),
		onError: (error) => {
			toast.error(
				error instanceof ApiError
					? error.message
					: "Could not open the door. Try again."
			);
			// A refusal means our picture of the door is stale.
			queryClient.invalidateQueries({ queryKey: ADVENT_QUERY_KEY });
		},
		onSuccess: (res) => {
			queryClient.setQueryData(ADVENT_QUERY_KEY, res.state);
			// What was behind the door can be opened or equipped at once.
			invalidate();
			queryClient.invalidateQueries({ queryKey: NEWS_KEY });
			setPicked(res.day);
			setRevealed({
				day: res.day,
				keepsake: res.keepsake,
				paid: res.paid,
				reduced: res.reduced,
			});
			announce(`Door ${res.day} opened: ${rewardListText(res.paid)}`);
		},
	});

	const { today } = calendar;
	const revealedDay = revealed?.day ?? null;
	useEffect(() => {
		centreDoor(frame.current, revealedDay ?? today);
	}, [revealedDay, today]);

	const selected = picked ?? firstDoor(calendar.doors, today);
	const door = calendar.doors.find((d) => d.day === selected);
	const todayDoor = calendar.doors.find((d) => d.day === today);
	const canAct = viewer !== null && !viewer.banned;
	const canOpenOne =
		canAct &&
		calendar.doors.some(
			(d) =>
				d.state === "ready" ||
				d.snowReady ||
				(d.state === "late" && lateReady(viewer))
		);
	// The 3D present loads while the viewer looks, so the reveal starts in 3D.
	useEffect(() => {
		if (canOpenOne) {
			warmGift3D();
		}
	}, [canOpenOne]);

	const openDoor = (day: number) => {
		if (!(open.isPending || revealed)) {
			warmGift3D();
			open.mutate(day);
		}
	};
	const pick = (day: number) => {
		setPicked(day);
		const target = calendar.doors.find((d) => d.day === day);
		// A missed door is not opened by the click: the viewer picks which one the
		// play time goes to, with the button in the door panel.
		if (canAct && target && (target.state === "ready" || target.snowReady)) {
			openDoor(day);
		}
	};
	// A link to a door (`?door=24`, the home page's Open) is a press on it.
	const linked = useRef(false);
	useEffect(() => {
		const asked = new URLSearchParams(window.location.search).get("door");
		const day = Number(asked);
		if (!linked.current && calendar.doors.some((d) => d.day === day)) {
			pick(day);
		}
		linked.current = true;
	});
	const finishReveal = () => {
		if (!revealed) {
			return;
		}
		const { day } = revealed;
		setRevealed(null);
		setLanded(day);
		moveFocus(() =>
			frame.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)
		);
	};
	const showToday = () => {
		setPicked(today);
		document
			.getElementById("advent-door")
			?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
	};
	return (
		<div>
			{todayDoor ? (
				<TodayBar
					door={todayDoor}
					onOpen={() => pick(todayDoor.day)}
					onShow={showToday}
					pending={open.isPending}
					viewer={viewer}
				/>
			) : null}
			{calendar.phase === "keepsake" ? (
				<p className="mb-3 rounded-2xl bg-tint px-4 py-3 text-[15px]">
					The calendar is over.{" "}
					{viewer
						? "This room shows what each present gave you, until"
						: "Sign in to see what each present gave you, until"}{" "}
					{lastShownDay(calendar.closesAt)}.
				</p>
			) : null}
			<AdventScene
				busy={open.isPending ? (open.variables ?? null) : null}
				calendar={calendar}
				frameRef={frame}
				onPick={pick}
				selected={selected}
				viewer={viewer}
			/>
			{revealed ? (
				<RevealCard onDone={finishReveal} revealed={revealed} />
			) : null}
			<p className="mt-2 text-muted-foreground text-xs md:hidden">
				Swipe sideways to see the whole room.
			</p>
			<div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				{door ? (
					<DoorPanel
						calendar={calendar}
						door={door}
						onOpen={openDoor}
						opening={open.isPending}
						viewer={viewer}
					/>
				) : null}
				<div className="space-y-4">
					<NextDoor calendar={calendar} onDue={onDue} />
					<RulesPanel calendar={calendar} />
				</div>
			</div>
			<Collected
				calendar={calendar}
				landed={landed}
				onPick={setPicked}
				selected={selected}
				viewer={viewer}
			/>
		</div>
	);
}

/**
 * The advent calendar below the page title. `initial` is the server's first
 * answer (null when that request failed: the page then loads it here and
 * shows a retry on failure). The play time is asked again every minute while
 * it can still change what the viewer may open.
 */
export function AdventCalendar({ initial }: { initial: AdventState | null }) {
	const query = useQuery({
		initialData: initial ?? undefined,
		queryFn: fetchAdvent,
		queryKey: ADVENT_QUERY_KEY,
		refetchInterval: livePoll<AdventState>((data) =>
			waitingForPlay(data) ? ADVENT_REFRESH_SECONDS * 1000 : false
		),
		retry: false,
		staleTime: 30_000,
	});
	if (!query.data) {
		// No answer yet: still loading unless the request failed.
		return query.isError ? (
			<QueryError
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load the Advent Calendar"
			/>
		) : (
			<Skeleton className="aspect-[1200/640] w-full rounded-3xl" />
		);
	}
	const { calendar, viewer } = query.data;
	if (!calendar) {
		return (
			<p className="rounded-3xl bg-card p-6 text-[15px] text-muted-foreground">
				There is no Advent Calendar right now.
			</p>
		);
	}
	return (
		<AdventView
			calendar={calendar}
			key={calendar.year}
			onDue={() => {
				window.setTimeout(() => query.refetch(), 1500);
			}}
			viewer={viewer}
		/>
	);
}
