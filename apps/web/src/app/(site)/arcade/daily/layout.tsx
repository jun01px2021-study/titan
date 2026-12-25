import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";

export default function DailyGamesLayout({
	children,
}: {
	children: ReactNode;
}) {
	return <ChanceGames>{children}</ChanceGames>;
}
