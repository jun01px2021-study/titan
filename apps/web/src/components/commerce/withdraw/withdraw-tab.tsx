"use client";

// The Bank's Withdraw tab (#524): what the player needs first, then TF2 items
// from Titan Bot or Refined Metal from staff.

import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { useState } from "react";

import { WithdrawCard } from "../exchange/convert-cards";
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
	const [kind, setKind] = useState<"items" | "metal">("items");
	const requirements = useWithdrawRequirements();
	return (
		<div className="space-y-4">
			<WithdrawRequirements query={requirements} />
			<Tabs
				onValueChange={(next) => setKind(next as "items" | "metal")}
				value={kind}
			>
				<TabsList aria-label="What to withdraw">
					<TabsTrigger value="items">TF2 items</TabsTrigger>
					<TabsTrigger value="metal">Refined Metal</TabsTrigger>
				</TabsList>
			</Tabs>
			{kind === "items" ? (
				<WithdrawItems
					data={data}
					onMetal={() => setKind("metal")}
					requirements={requirements.data}
				/>
			) : (
				<WithdrawCard data={data} meta={meta} />
			)}
		</div>
	);
}
