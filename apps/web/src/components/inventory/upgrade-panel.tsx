"use client";

// The upgrades in the window of one of your items: enchant it to the next
// rarity (#298), combine its duplicates into it (#265), or trade it up with
// nine others on the Blueprints page (#342). It asks the server what this copy
// can do, and is not there for an item without any.
import type { EnchantView } from "@hype/contracts/item-upgrade-schema";
import {
	isUpgradeQuality,
	TRADE_UP_COUNT,
	tradeUpFrom,
} from "@hype/contracts/item-upgrades";
import { LayersIcon, SparklesIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BlueprintCraftLink } from "@/components/blueprints/craft-link";
import { HoldButton } from "@/components/core/micro/hold-button";
import { Credits } from "@/components/core/num";
import { useT } from "@/i18n/provider";
import { qualityTextColor } from "@/lib/name-color";

import type { InventoryRow } from "./types";
import { UpgradeCombine } from "./upgrade-combine";
import { useEnchant, useUpgrades } from "./use-upgrades";

/** One upgrade: its name, what it does, and its controls. */
export function UpgradePart({
	children,
	icon,
	text,
	title,
}: {
	children: ReactNode;
	icon: ReactNode;
	text: ReactNode;
	title: ReactNode;
}) {
	return (
		<section className="grid gap-2">
			<h3 className="flex items-center gap-2 font-medium text-sm">
				{icon}
				{title}
			</h3>
			<p className="text-muted-foreground text-xs">{text}</p>
			{children}
		</section>
	);
}

const Quality = ({ name }: { name: string }) => (
	<span style={{ color: qualityTextColor(name) }}>{name}</span>
);

function Enchant({ id, view }: { id: string; view: EnchantView }) {
	const t = useT();
	const { chance, closed, cost, from, to } = view;
	const enchant = useEnchant(id);
	return (
		<UpgradePart
			icon={<SparklesIcon aria-hidden className="size-4 shrink-0" />}
			text={
				closed ??
				t(
					"{chance}% chance that it works. When it does not, the credits are gone and your item stays as it is. It keeps its number, level and history.",
					{ chance }
				)
			}
			title={
				<span>
					Enchant <Quality name={from} /> to <Quality name={to} />
				</span>
			}
		>
			{closed ? null : (
				<HoldButton
					busy={enchant.isPending}
					className="justify-self-start max-sm:w-full"
					disabled={enchant.isPending}
					onConfirm={() => enchant.mutate({ cost })}
					size="sm"
					variant="outline"
				>
					Hold to enchant for <Credits cents={cost} />
				</HoldButton>
			)}
		</UpgradePart>
	);
}

function UpgradePanel({
	item,
}: {
	item: Pick<InventoryRow, "id" | "quality" | "wrap">;
}) {
	const t = useT();
	const { id, quality, wrap } = item;
	const { data } = useUpgrades(id, isUpgradeQuality(quality) && !wrap);
	if (!(data?.combine || data?.enchant)) {
		return null;
	}
	const { combine, enchant } = data;
	const tradeUp = tradeUpFrom(quality);
	return (
		<div className="grid gap-4 rounded-lg bg-tint p-3">
			{enchant ? <Enchant id={id} view={enchant} /> : null}
			{combine ? (
				<UpgradePart
					icon={<LayersIcon aria-hidden className="size-4 shrink-0" />}
					text={t(
						"Other copies of this item go into this one and give it XP. They are gone for good."
					)}
					title={t("Combine duplicates")}
				>
					<UpgradeCombine id={id} view={combine} />
				</UpgradePart>
			) : null}
			{tradeUp ? (
				<Link
					className="text-sm underline underline-offset-2 hover:text-foreground"
					href={`/blueprints/${tradeUp.id}` as Route}
				>
					{t("Trade up {count} {from} items for 1 {to} item", {
						count: TRADE_UP_COUNT,
						from: tradeUp.from,
						to: tradeUp.to,
					})}
				</Link>
			) : null}
		</div>
	);
}

/** What you can make with an item of yours: its recipe, and its upgrades. */
export const CraftPanels = ({
	item,
}: {
	item: Pick<InventoryRow, "id" | "legacyId" | "quality" | "wrap">;
}) => (
	<>
		<BlueprintCraftLink item={item} />
		<UpgradePanel item={item} />
	</>
);
