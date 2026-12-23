"use client";

import type { AgeStatus } from "@hype/contracts/age";
import { isMinor } from "@hype/contracts/age";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { PageContainer } from "@/components/site/page-header";
import { useMe } from "@/hooks/use-me";

import { arcadeGateView } from "./arcade-gate-view";
import { useAgeAnswered } from "./use-age-answered";

// Its own chunk: only a signed-in player without the 18+ answer loads it.
const ArcadeAdultCard = dynamic(() =>
	import("./arcade-adult-card").then((m) => m.ArcadeAdultCard)
);

/**
 * The 18+ gate in front of every game of chance (chance-games.tsx) and the
 * inventory's Chests view, shown once: a signed-in player without the 18+
 * answer sees the question instead of the page. The provably fair pages stay
 * readable (the gate links to them for the odds). Signed out, the pages show
 * as before (every play needs sign-in and the answer).
 */
export function ArcadeAgeGate({
	children,
	stay = false,
}: {
	children: ReactNode;
	/** "I'm under 18" stays on the page (the inventory) instead of going to the Arcade. */
	stay?: boolean;
}) {
	const { data: me } = useMe();
	const pathname = usePathname();
	const router = useRouter();
	const applyAnswer = useAgeAnswered();
	const view = arcadeGateView(me, pathname);
	if (view === "page") {
		return children;
	}
	if (view === "nothing") {
		return null;
	}
	const answered = (age: AgeStatus) => {
		if (isMinor(age.bracket) && !stay) {
			router.replace("/arcade");
		}
		applyAnswer(age);
	};
	const card = <ArcadeAdultCard onAnswered={answered} />;
	// Inside the inventory the page has its margins already.
	return stay ? card : <PageContainer>{card}</PageContainer>;
}
