import type { ReactNode } from "react";

import { ChanceGames } from "@/components/age/chance-games";

export default function GiveawaysLayout({ children }: { children: ReactNode }) {
	return <ChanceGames>{children}</ChanceGames>;
}
