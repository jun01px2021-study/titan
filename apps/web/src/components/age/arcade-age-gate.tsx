"use client";

import type { AgeStatus } from "@hype/contracts/age";
import { isMinor } from "@hype/contracts/age";
import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { useMe } from "@/hooks/use-me";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

import { arcadeGateView } from "./arcade-gate-view";
import { ArcadeSignInCard } from "./arcade-sign-in-card";

// Its own chunk: only a signed-in player without the 18+ answer loads it.
const ArcadeAdultCard = dynamic(() =>
	import("./arcade-adult-card").then((m) => m.ArcadeAdultCard)
);

/**
 * The 18+ gate in front of every page under /arcade and the inventory's
 * Chests view, shown once: a signed-in
 * player without the 18+ answer sees the question instead of the page. The
 * provably fair pages stay readable (the gate links to them for the odds).
 * Signed out, the pages show as before (every play needs sign-in and the
 * answer); the Arcade landing adds a sign-in card on top, because the game
 * sends players to titan.tf/arcade to confirm. The layout already answers 404
 * for under-18 players and while the `arcade` kill switch is off.
 */
export function ArcadeAgeGate({
	children,
	stay = false,
}: {
	children: ReactNode;
	/** "I'm under 18" stays on the page (the inventory) instead of going home. */
	stay?: boolean;
}) {
	const { data: me } = useMe();
	const pathname = usePathname();
	const queryClient = useQueryClient();
	const router = useRouter();
	const view = arcadeGateView(me, pathname);
	if (view === "page") {
		return children;
	}
	if (view === "page-with-sign-in") {
		return (
			<>
				<ArcadeSignInCard />
				{children}
			</>
		);
	}
	if (view === "nothing") {
		return null;
	}
	const answered = (age: AgeStatus) => {
		queryClient.setQueryData<Me | null>(ME_QUERY_KEY, (m) =>
			m ? { ...m, age } : m
		);
		if (isMinor(age.bracket) && !stay) {
			router.replace("/");
		}
		router.refresh();
	};
	return <ArcadeAdultCard onAnswered={answered} />;
}
