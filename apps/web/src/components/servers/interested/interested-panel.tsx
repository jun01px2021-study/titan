"use client";

import type { InterestedState } from "@hype/contracts/interested";
import {
	INTERESTED_JOIN_PARAM,
	type InterestedTarget,
	interestedKey,
} from "@hype/contracts/interested-limits";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { Spinner } from "@hype/ui/components/spinner";
import { cn } from "@hype/ui/lib/utils";
import { HandIcon, XIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { useMe } from "@/hooks/use-me";
import { useNow } from "@/hooks/use-now";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import { InterestedJoin } from "./interested-join";
import { helpLine, isEnough } from "./interested-model";
import { InterestedPeople } from "./interested-people";
import { useInterested, useSetInterested } from "./use-interested";

/** The minutes left are all that changes by itself. */
const TICK_MS = 20_000;

/**
 * lobby: on the Play page's dark card, between its other buttons. card: a
 * panel of its own on a server's or a mission's page.
 */
type Look = "card" | "lobby";

const LOOKS: Record<Look, { button: string; panel: string }> = {
	card: {
		button: "min-h-11 w-full sm:w-auto",
		panel:
			"flex flex-col gap-3 rounded-2xl bg-card p-4 sm:flex-row sm:items-center sm:justify-between",
	},
	lobby: { button: "mt-2 min-h-11 w-full", panel: "mt-3" },
};

interface InterestedPanelProps {
	className?: string;
	look?: Look;
	target: InterestedTarget;
}

/** "Interested", then the same place switches it off again. */
function Toggle({ look, state }: { look: Look; state: InterestedState }) {
	const pathname = usePathname();
	const { data: me } = useMe();
	const set = useSetInterested(state.target);
	const lobby = look === "lobby";
	const className = cn(
		LOOKS[look].button,
		lobby && "lobby-secondary justify-center"
	);
	if (!me) {
		return (
			<a
				className={
					lobby
						? className
						: cn(buttonVariants({ variant: "outline" }), className)
				}
				href={steamSignInUrl(pathname || "/servers")}
			>
				<HandIcon aria-hidden="true" className="size-4" />
				Sign in to take part
			</a>
		);
	}
	const label = state.mine ? "Not interested any more" : "Interested";
	const Icon = state.mine ? XIcon : HandIcon;
	const press = () => set.mutate(!state.mine);
	return lobby ? (
		<button
			className={className}
			disabled={set.isPending}
			onClick={press}
			type="button"
		>
			{set.isPending ? (
				<Spinner />
			) : (
				<Icon aria-hidden="true" className="size-4" />
			)}
			{label}
		</button>
	) : (
		<Button
			busy={set.isPending}
			className={className}
			onClick={press}
			variant={state.mine ? "outline" : "default"}
		>
			<Icon aria-hidden="true" className="size-4" />
			{label}
		</Button>
	);
}

function Panel({ className, look = "card", target }: InterestedPanelProps) {
	const key = interestedKey(target);
	const now = useNow(TICK_MS);
	const { data: state, isPending } = useInterested(key);
	// From the notice's link: the others may have joined and be gone already.
	const invited = useSearchParams().get(INTERESTED_JOIN_PARAM) === key;
	const { panel, button } = LOOKS[look];
	if (isPending) {
		return look === "lobby" ? (
			<Skeleton className={cn("mt-3 h-26 w-full bg-white/10", className)} />
		) : (
			<Skeleton className={cn("h-36 w-full rounded-2xl sm:h-24", className)} />
		);
	}
	if (!state?.available) {
		return null;
	}
	const joins = invited || (state.mine && isEnough(state));
	return (
		<section aria-label="Interested players" className={cn(panel, className)}>
			<div className="min-w-0">
				<InterestedPeople state={state} />
				<p
					className={cn(
						"text-sm",
						look === "lobby" ? "opacity-85" : "text-muted-foreground"
					)}
				>
					{helpLine(state, now)}
				</p>
			</div>
			<div className="flex shrink-0 flex-col sm:items-end sm:gap-2">
				{joins ? (
					<InterestedJoin
						className={cn(button, "mb-2 sm:mb-0")}
						target={target}
					/>
				) : null}
				<Toggle look={look} state={state} />
			</div>
		</section>
	);
}

/**
 * "Interested" (#1922) for a server, a playlist or a mission: how many would
 * play it now and who, the button to be one of them, and Join once enough
 * are. Nothing shows when none of our servers can run it.
 */
export function InterestedPanel(props: InterestedPanelProps) {
	return (
		<Suspense fallback={null}>
			<Panel {...props} />
		</Suspense>
	);
}
