"use client";

import {
	COLOURED_GEMS,
	type ColouredGemItem,
	GEM_COLOURS,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemSpend,
	ColouredGemSpendInput,
	ColouredGemSummary,
} from "@hype/contracts/coloured-gems";
import { findFlairItem } from "@hype/contracts/flair-catalog";
import { FLAIR_KIND_LABEL } from "@hype/contracts/flair-item";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useId, useState } from "react";

import { ITEM_TILES } from "@/components/commerce/item-tiles";
import { toastError } from "@/components/commerce/use-api-error";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { CurrencyIcon } from "@/components/core/currency-icon";
import { MY_FLAIR_QUERY_KEY } from "@/components/flair/flair-key";
import { SiteLookArt } from "@/components/items/site-look-art";
import { SectionTitle } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { gemsOf } from "./gem-math";
import { useRefreshColouredGems } from "./use-coloured-gems";

const nameOf = (id: string) => findFlairItem(id)?.name ?? id;

function useSpend() {
	const queryClient = useQueryClient();
	const refresh = useRefreshColouredGems();
	const attempts = useAttemptKeys();
	return useMutation({
		mutationFn: (body: ColouredGemSpendInput) =>
			api.post<ColouredGemSpend>("/api/commerce/coloured-gems/spend", body, {
				idempotencyKey: attempts.keyFor(body.itemId, body),
			}),
		onError: (error, body) => {
			attempts.settle(body.itemId, error);
			toastError(error);
			refresh();
		},
		onSuccess: (res) => {
			attempts.done(res.itemId);
			toast.success(`${nameOf(res.itemId)} is yours. Wear it in your Loadout.`);
			queryClient.invalidateQueries({ queryKey: MY_FLAIR_QUERY_KEY });
			refresh();
		},
	});
}

function LookAction({
	balance,
	busy,
	colour,
	look: { id, price },
	onSpend,
	owned,
}: {
	balance: number;
	busy: boolean;
	colour: GemColour;
	look: ColouredGemItem;
	onSpend: () => void;
	owned: boolean;
}) {
	if (owned) {
		return (
			<Button
				className="w-full"
				nativeButton={false}
				render={<Link href={"/loadout/website#look" as Route} />}
				size="sm"
				variant="outline"
			>
				Wear it
			</Button>
		);
	}
	if (balance < price) {
		return (
			<p className="grid h-8 place-items-center text-muted-foreground text-xs">
				{countLabel(price - balance, "more gem")} to go
			</p>
		);
	}
	return (
		<ConfirmDialog
			confirmLabel="Get it"
			description={`You will have ${countLabel(balance - price, `${colour} gem`)} left. You can't trade or sell this look.`}
			onConfirm={onSpend}
			title={`Get ${nameOf(id)} for ${countLabel(price, `${colour} gem`)}?`}
			trigger={
				<Button busy={busy} className="w-full" size="sm" variant="secondary" />
			}
		>
			Get it
		</ConfirmDialog>
	);
}

/** The fixed set of looks each colour buys, one colour at a time. */
export function GemLooks({ summary }: { summary: ColouredGemSummary }) {
	const titleId = useId();
	const [colour, setColour] = useState<GemColour>("red");
	const spend = useSpend();
	const { currency, items, name } = COLOURED_GEMS[colour];
	const { balance } = gemsOf(summary, colour);
	return (
		<section aria-labelledby={titleId} className="space-y-3">
			<SectionTitle
				hint="Each colour buys its own looks for your profile, always at the same price."
				id={titleId}
			>
				Spend
			</SectionTitle>
			<fieldset className="flex min-w-0 flex-wrap gap-1.5">
				<legend className="sr-only">Colour of gem</legend>
				{GEM_COLOURS.map((option) => (
					<Button
						aria-pressed={option === colour}
						key={option}
						onClick={() => setColour(option)}
						size="sm"
						variant={option === colour ? "secondary" : "ghost"}
					>
						<CurrencyIcon currency={COLOURED_GEMS[option].currency} />
						{COLOURED_GEMS[option].name}
					</Button>
				))}
			</fieldset>
			<ul aria-label={`Looks for ${name.toLowerCase()}`} className={ITEM_TILES}>
				{items.map((look) => {
					const item = findFlairItem(look.id);
					return item ? (
						<li
							className="relative flex flex-col gap-2 rounded-lg border bg-card p-2"
							key={look.id}
						>
							<span className="aspect-square overflow-hidden rounded-md">
								<SiteLookArt id={look.id} name={item.name} />
							</span>
							<div className="min-w-0 space-y-0.5 px-0.5">
								<h3 className="truncate font-medium text-sm" title={item.name}>
									{item.name}
								</h3>
								<p className="flex items-center justify-between gap-2 text-muted-foreground text-xs">
									<span className="truncate">
										{FLAIR_KIND_LABEL[item.kind]}
									</span>
									<CurrencyAmount
										amount={look.price}
										className="shrink-0 font-medium text-foreground"
										currency={currency}
									/>
								</p>
							</div>
							<div className="mt-auto">
								<LookAction
									balance={balance}
									busy={spend.isPending && spend.variables?.itemId === look.id}
									colour={colour}
									look={look}
									onSpend={() =>
										spend.mutate({ itemId: look.id, price: look.price })
									}
									owned={summary.owned.includes(look.id)}
								/>
							</div>
						</li>
					) : null;
				})}
			</ul>
		</section>
	);
}
