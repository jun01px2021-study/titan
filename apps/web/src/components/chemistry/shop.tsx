"use client";

import type {
	ChemistryPurchaseResult,
	ChemistryTarget,
} from "@hype/contracts/chemistry";
import { CHEMISTRY_RULES } from "@hype/contracts/chemistry-rules";
import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { CatalogPick, fromDef } from "@/components/items/picker/catalog-pick";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";

import { CHEMISTRY_KEY, useBuySet } from "./hooks";

const { gems, rarity } = CHEMISTRY_RULES.shop;
const price = `${formatNumber(gems)} gems`;

const toItem = (t: ChemistryTarget) => ({
	...fromDef(t.item),
	count: t.owned > 0 ? t.owned : null,
});

async function searchTargets(q: string) {
	const res = await api.get<{ items: ChemistryTarget[] }>(
		"/api/chemistry/targets",
		{ q }
	);
	return res.items;
}

const ownedLine = (t: ChemistryTarget) =>
	t.owned > 0 ? `You own ${formatNumber(t.owned)}` : "You own none yet";

/** Buy the shop set (Holy) for an item you pick. */
export function BuySet() {
	const [picked, setPicked] = useState<ChemistryTarget | null>(null);
	const buy = useBuySet((res: ChemistryPurchaseResult) => {
		toast.success(`Bought a ${res.set.set.name}. Start it below.`);
		setPicked(null);
	});

	return (
		<div className="space-y-3">
			<CatalogPick
				description="Search by name. Copies you own can go into the set."
				id="chem-target"
				label={`Buy a ${rarity} set for ${price}: pick the item it names`}
				meta={ownedLine}
				minSearch={2}
				onPick={setPicked}
				queryKey={(q) => [...CHEMISTRY_KEY, "targets", q]}
				search={searchTargets}
				title={`Item for a ${rarity} Chemistry Set`}
				toItem={toItem}
				value={picked}
			/>
			<ConfirmDialog
				confirmLabel={`Buy for ${price}`}
				description={
					picked
						? `It takes ${CHEMISTRY_RULES.copiesNeeded[rarity]} copies of ${plainText(picked.item.name)} (you own ${picked.owned} you can add) and gives one ${rarity} ${plainText(picked.item.name)}.`
						: null
				}
				onConfirm={() => {
					if (picked) {
						buy.mutate(picked.item.itemId);
					}
				}}
				onOpenChange={(open) => (open ? null : setPicked(null))}
				open={picked !== null}
				title={
					picked
						? `Buy a ${rarity} Chemistry Set: ${plainText(picked.item.name)}?`
						: "Buy a set?"
				}
			/>
			{buy.isPending ? (
				<Button disabled size="sm" variant="ghost">
					Buying
				</Button>
			) : null}
		</div>
	);
}
