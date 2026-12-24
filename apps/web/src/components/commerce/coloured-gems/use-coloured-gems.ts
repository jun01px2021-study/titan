import type { ColouredGemSummary } from "@hype/contracts/coloured-gems";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

const COLOURED_GEMS_KEY = ["commerce", "coloured-gems"] as const;

/** The viewer's coloured gems, for the page and the wallet card. */
export const useColouredGems = (enabled = true) =>
	useQuery({
		enabled,
		queryFn: () => api.get<ColouredGemSummary>("/api/commerce/coloured-gems"),
		queryKey: COLOURED_GEMS_KEY,
	});

/** Read the balances and the ledger again after a change or a purchase. */
export function useRefreshColouredGems() {
	const queryClient = useQueryClient();
	return () => {
		queryClient.invalidateQueries({ queryKey: COLOURED_GEMS_KEY });
		queryClient.invalidateQueries({ queryKey: ["commerce", "ledger"] });
	};
}
