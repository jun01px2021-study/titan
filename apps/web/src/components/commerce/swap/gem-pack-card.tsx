"use client";

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { CreditCardIcon } from "lucide-react";

import { useIsMinor } from "@/components/age/use-minor";
import { formatNumber } from "@/lib/format";

import { formatUsd } from "../format";
import { useCheckout } from "../polar-checkout";
import type { CommerceMeta } from "../types";
import { AssetIcon } from "./asset-icon";

/** Gems by card (#501): shown only while the server sells a pack. */
export function GemPackCard({
	pack,
}: {
	pack: NonNullable<CommerceMeta["gemPack"]> | null;
}) {
	const minor = useIsMinor();
	const { pending, start } = useCheckout();
	if (!pack || minor) {
		return null;
	}
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Gems with card</CardTitle>
				<CardDescription>
					These gems are for spending on this site, not for withdrawing TF2
					items. Pay once through our payment partner, who may add tax. You must
					be 18 or older. If the payment is refunded, the gems are taken back.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-wrap items-center justify-between gap-3">
				<p className="flex items-center gap-2 font-medium">
					<AssetIcon asset="gems" />
					{formatNumber(pack.gems)} gems for{" "}
					{formatUsd(pack.amountCents, pack.currency)}
				</p>
				<Button
					busy={pending}
					onClick={() => start("gem-pack")}
					variant="outline"
				>
					<CreditCardIcon />
					Buy with card
				</Button>
			</CardContent>
		</Card>
	);
}
