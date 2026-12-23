"use client";

// The Bank's Withdraw tab (#524): what the player needs first, then
// everything Titan Bot can give, metal and keys included.

import {
	useWithdrawRequirements,
	WithdrawRequirements,
} from "../exchange/withdraw-requirements";
import type { CommerceMeta, ExchangeOverview } from "../types";
import { WithdrawItems } from "./withdraw-items";

export function WithdrawTab({
	data,
	meta,
}: {
	data: ExchangeOverview;
	meta: CommerceMeta;
}) {
	const requirements = useWithdrawRequirements();
	return (
		<div className="space-y-4">
			<WithdrawRequirements query={requirements} />
			<WithdrawItems data={data} meta={meta} requirements={requirements.data} />
		</div>
	);
}
