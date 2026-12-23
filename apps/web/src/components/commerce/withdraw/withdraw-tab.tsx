"use client";

// The Bank's Withdraw tab (#524): what the player needs first, then
// everything Titan Bot can give, metal and keys included.

import {
	useWithdrawRequirements,
	WithdrawRequirements,
} from "../exchange/withdraw-requirements";
import type { ExchangeOverview } from "../types";
import { requirementsTitle } from "./model";
import { useWithdrawStock } from "./use-withdraw-items";
import { WithdrawItems } from "./withdraw-items";

export function WithdrawTab({ data }: { data: ExchangeOverview }) {
	const requirements = useWithdrawRequirements();
	const stock = useWithdrawStock();
	return (
		<div className="space-y-4">
			<WithdrawRequirements
				query={requirements}
				title={requirementsTitle(
					requirements.data?.allowed ?? false,
					stock.data?.delivery
				)}
			/>
			<WithdrawItems data={data} requirements={requirements.data} />
		</div>
	);
}
