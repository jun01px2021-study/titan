"use client";

// "Your contracts" on a page that has no hub of its own, such as the Guild
// tab: the same data and the same buttons as on the board's tabs.
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { CONTRACTS_HUB_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";

import { useHubClock } from "./hub-clock";
import { ms } from "./hub-model";
import { HUB, useHubActions } from "./use-hub-actions";
import { YourContracts } from "./your-contracts";

export function YourContractsLive({ initial }: { initial: ContractsHub }) {
	const { data: hub } = useQuery({
		initialData: initial,
		queryFn: () => api.get<ContractsHub>(HUB),
		queryKey: CONTRACTS_HUB_KEY,
		refetchInterval: livePoll(60_000),
		refetchOnWindowFocus: true,
	});
	const actions = useHubActions(hub);
	const nowMs = useHubClock(ms(hub.now) ?? 0);
	return <YourContracts actions={actions} hub={hub} nowMs={nowMs} />;
}
