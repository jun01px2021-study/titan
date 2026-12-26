"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { MAX_BUY_AMOUNT } from "@hype/contracts/commerce";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { AmountControl } from "@/components/core/amount-control";
import { GemsIcon } from "@/components/core/currency-icon";
import { Num } from "@/components/core/num";
import { useMe } from "@/hooks/use-me";
import { mostAffordable } from "@/lib/amount";
import { api } from "@/lib/api-client";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import {
	useAttemptKeys,
	useInvalidateCommerce,
	useShowNewPrice,
} from "./hooks";
import { GetCurrencyButton, MissingNote } from "./swap/get-currency-button";
import type { PurchaseResult, ShopItem } from "./types";
import { toastBuyError } from "./use-api-error";

/**
 * Buys something for gems on its card (EXP packs, cheat codes): how many, and
 * one Buy button with the price of them all (#1823).
 */
export function GemBuy({
	item,
	onBought,
	path,
	price,
	was = price,
}: {
	item: ShopItem;
	/** `name` counts them ("3 × EXP Pack"); `from` is the button pressed. */
	onBought: (name: string, from: HTMLElement | null) => void;
	path: string;
	/** Gems for one, today. */
	price: number;
	/** Gems for one before today's sale. */
	was?: number;
}) {
	const { data: me } = useMe();
	const here = usePathname();
	const invalidate = useInvalidateCommerce();
	const attempts = useAttemptKeys();
	const showNewPrice = useShowNewPrice();
	const [amount, setAmount] = useState(1);
	const button = useRef<HTMLButtonElement>(null);
	const buy = useMutation({
		mutationFn: () =>
			api.post<PurchaseResult>(
				path,
				{ amount, expectedPrice: price, itemId: item.id },
				{ idempotencyKey: attempts.keyFor("buy", { amount, price }) }
			),
		onError: (e) => {
			attempts.settle("buy", e);
			showNewPrice(e, item.id);
			toastBuyError(e);
		},
		onSuccess: (res) => {
			attempts.done("buy");
			setAmount(1);
			const count = res.items.length;
			onBought(
				`${count > 1 ? `${count} × ` : ""}${plainText(res.items[0]?.name ?? item.name)}`,
				button.current
			);
			invalidate();
		},
	});
	const gems = me?.balances.gems ?? 0;
	const missing = price * amount - gems;
	const cost = (
		<>
			<GemsIcon className="size-3.5" />
			{price < was ? (
				<>
					<s className="text-muted-foreground">
						<span className="sr-only">Was </span>
						<Num value={was * amount} />
					</s>
					<span className="sr-only">, now </span>
				</>
			) : null}
			<Num value={price * amount} />
			<span className="sr-only"> gems</span>
		</>
	);
	if (me === null) {
		return (
			<Button
				className="w-full"
				nativeButton={false}
				render={<a href={steamSignInUrl(here)} />}
				size="sm"
				variant="secondary"
			>
				Sign in
				{cost}
			</Button>
		);
	}
	return (
		<div className="grid gap-1.5">
			{me ? (
				<AmountControl
					disabled={buy.isPending}
					label={`How many of ${plainText(item.name)}`}
					limit={MAX_BUY_AMOUNT}
					most={mostAffordable(gems, price, MAX_BUY_AMOUNT)}
					onChange={setAmount}
					size="sm"
					value={amount}
				/>
			) : null}
			{me && missing > 0 ? (
				<>
					<MissingNote
						amount={missing}
						currency="gems"
						price={price * amount}
					/>
					<GetCurrencyButton
						amount={missing}
						className="w-full"
						currency="gems"
						size="sm"
						variant="secondary"
					/>
				</>
			) : (
				<Button
					busy={buy.isPending}
					className="w-full"
					disabled={!me}
					onClick={() => buy.mutate()}
					ref={button}
					size="sm"
					variant="secondary"
				>
					{amount > 1 ? `Buy ${amount}` : null}
					{cost}
				</Button>
			)}
		</div>
	);
}
