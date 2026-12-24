import type { ReactNode } from "react";

import { WeaponVotesVisit } from "@/components/workshop/new-weapon-votes";

/**
 * Around the votes, so what is new stays known from one list to the next:
 * the page itself starts over with every `?list=`.
 */
export default function BalanceLayout({ children }: { children: ReactNode }) {
	return <WeaponVotesVisit>{children}</WeaponVotesVisit>;
}
