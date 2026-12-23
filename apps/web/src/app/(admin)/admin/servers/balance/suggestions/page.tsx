import { BALANCE_LIST_IDS } from "@hype/contracts/balance/lists";
import { redirect } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import {
	balanceSuggestionsHref,
	WAITING_VOTES_HREF,
} from "@/components/servers/admin/balance/balance-links";
import { balanceTotals } from "@/lib/balance-totals";

/** The staff tiles open the first list with a passed vote that waits. */
export default async function Page() {
	await requireAdminRole("mod", WAITING_VOTES_HREF);
	const totals = await balanceTotals("passed");
	const [first] = BALANCE_LIST_IDS;
	redirect(
		balanceSuggestionsHref(
			BALANCE_LIST_IDS.find((list) => totals[list] > 0) ?? first
		)
	);
}
