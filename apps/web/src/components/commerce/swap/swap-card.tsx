"use client";

// The Bank's one exchange (#1734): what you pay on top, what you receive
// below, and a round arrow that turns the two around when the opposite
// exchange exists.

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import { cn } from "@hype/ui/lib/utils";
import { ArrowDownIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatCreditsFull, formatNumberFull } from "@/lib/format";

import { formatUsd } from "../format";
import { AssetPicker } from "./asset-picker";
import { ItemsLink } from "./items-link";
import {
	ASSET_NAMES,
	type Asset,
	flipPair,
	isItemsForGems,
	type Pair,
	type Side,
} from "./pairs";
import {
	assetText,
	choicesOf,
	cleanAmount,
	type SwapFacts,
	type SwapQuote,
	typedSide,
	worthText,
} from "./quote";

const AMOUNT = "font-display font-extrabold tabular-nums";
/** A long amount gets smaller, so a phone never cuts off its last digits. */
function sizeOf(text: string): string {
	if (text.length > 10) {
		return "text-lg md:text-xl";
	}
	return text.length > 6 ? "text-xl md:text-3xl" : "text-4xl md:text-4xl";
}

function amountText(asset: Asset, amount: number): string {
	if (asset === "credits") {
		return formatCreditsFull(amount);
	}
	return asset === "card" ? formatUsd(amount) : formatNumberFull(amount);
}

interface SideProps {
	balance: number | null;
	facts: SwapFacts;
	offered: readonly Pair[];
	onMax: (() => void) | null;
	onPair: (pair: Pair) => void;
	onRaw: (raw: string) => void;
	pair: Pair;
	quote: SwapQuote;
	raw: string;
	reasonId: string;
	side: Side;
}

function SwapSide({
	balance,
	facts,
	offered,
	onMax,
	onPair,
	onRaw,
	pair,
	quote,
	raw,
	reasonId,
	side,
}: SideProps) {
	const asset = pair[side];
	const amount = quote[side];
	const title = side === "pay" ? "You pay" : "You receive";
	const months = amount === 1 ? "month" : "months";
	const under = asset === "plus" ? months : worthText(asset, amount, facts);
	return (
		<div
			className="rounded-xl bg-tint p-4 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring"
			data-swap-side={side}
		>
			<div className="flex min-h-6 items-center justify-between gap-3 text-muted-foreground text-sm">
				<span>{title}</span>
				{balance === null ? null : (
					<span className="flex items-center gap-1.5">
						Balance{" "}
						<CurrencyAmount
							amount={balance}
							currency={asset === "credits" ? "credits" : "gems"}
						/>
						{onMax ? (
							<Button onClick={onMax} size="xs" variant="outline">
								Max
							</Button>
						) : null}
					</span>
				)}
			</div>
			<div className="flex items-center gap-3 py-1">
				{typedSide(pair) === side ? (
					<Input
						aria-describedby={quote.reason ? reasonId : undefined}
						aria-invalid={Boolean(quote.reason) && !quote.closed}
						aria-label={`${title}: ${asset === "plus" ? "months of Titan+" : ASSET_NAMES[asset]}`}
						autoComplete="off"
						className={cn(
							"h-12 flex-1 border-0 bg-transparent px-0 focus-visible:ring-0 aria-invalid:text-destructive aria-invalid:ring-0",
							AMOUNT,
							sizeOf(raw)
						)}
						inputMode="numeric"
						onChange={(e) => onRaw(cleanAmount(e.target.value))}
						placeholder="0"
						value={raw}
					/>
				) : (
					<output
						aria-label={`${title}: ${assetText(asset, amount)}`}
						className={cn(
							"flex h-12 min-w-0 flex-1 items-center",
							AMOUNT,
							sizeOf(amountText(asset, amount)),
							amount === 0 && "text-muted-foreground"
						)}
					>
						{amountText(asset, amount)}
					</output>
				)}
				<AssetPicker
					offered={offered}
					onPick={onPair}
					pair={pair}
					side={side}
				/>
			</div>
			<p className="min-h-5 text-muted-foreground text-sm">{under}</p>
		</div>
	);
}

const ROUND =
	"flex size-11 items-center justify-center rounded-full bg-card shadow-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring";

/** Turns the exchange around, or says why this one cannot. */
function FlipButton({
	offered,
	onPair,
	pair,
}: {
	offered: readonly Pair[];
	onPair: (pair: Pair) => void;
	pair: Pair;
}) {
	const [turns, setTurns] = useState(0);
	const flip = flipPair(pair, offered);
	if (!flip.pair) {
		const why = (
			<>
				<p>{flip.reason}</p>
				{isItemsForGems(pair.get, pair.pay) ? <ItemsLink /> : null}
			</>
		);
		return (
			<PopoverSheet
				className="w-64 items-start p-3 text-sm"
				fit
				label={<ArrowDownIcon aria-hidden="true" className="size-5" />}
				title="This exchange only goes one way"
				trigger={
					<button
						aria-label="Why this exchange doesn't turn around"
						className={cn(ROUND, "text-muted-foreground/60")}
						type="button"
					/>
				}
			>
				{(sheet) =>
					sheet ? (
						<SheetBody className="space-y-3 px-4 pb-4 text-sm">{why}</SheetBody>
					) : (
						why
					)
				}
			</PopoverSheet>
		);
	}
	const { pair: next } = flip;
	return (
		<button
			aria-label={`Turn around: pay ${ASSET_NAMES[next.pay]}, receive ${ASSET_NAMES[next.get]}`}
			className={cn(ROUND, "hover:bg-tint-strong")}
			onClick={() => {
				setTurns((n) => n + 1);
				onPair(next);
			}}
			type="button"
		>
			<ArrowDownIcon
				aria-hidden="true"
				className="size-5 duration-500 ease-(--ease-bounce) motion-safe:transition-transform"
				style={{ transform: `rotate(${turns * 180}deg)` }}
			/>
		</button>
	);
}

/** Packs, plans and round amounts, one tap away. */
function Choices({
	facts,
	onRaw,
	pair,
	quote,
}: Pick<SideProps, "facts" | "onRaw" | "pair" | "quote">) {
	const choices = choicesOf(pair, facts);
	if (choices.length === 0) {
		return null;
	}
	return (
		<ul aria-label="Amounts" className="flex flex-wrap gap-1.5 px-1">
			{choices.map((choice) => (
				<li key={choice.amount}>
					<Button
						aria-pressed={quote.amount === choice.amount}
						className="h-9 aria-pressed:bg-brand aria-pressed:text-brand-foreground"
						onClick={() => onRaw(String(choice.amount))}
						variant="outline"
					>
						{choice.label}
						{choice.note ? (
							<span className="font-normal text-xs opacity-80">
								{choice.note}
							</span>
						) : null}
					</Button>
				</li>
			))}
		</ul>
	);
}

export function SwapCard({
	balances,
	children,
	facts,
	offered,
	onPair,
	onRaw,
	pair,
	quote,
	raw,
}: {
	balances: { credits: number; gems: number };
	/** Details and the button, or what stands in their place. */
	children: (reasonId: string) => ReactNode;
	facts: SwapFacts;
	offered: readonly Pair[];
	onPair: (pair: Pair) => void;
	onRaw: (raw: string) => void;
	pair: Pair;
	quote: SwapQuote;
	raw: string;
}) {
	const reasonId = useId();
	const balanceOf = (asset: Asset) =>
		asset === "gems" || asset === "credits" ? balances[asset] : null;
	const side = {
		facts,
		offered,
		onPair,
		onRaw,
		pair,
		quote,
		raw,
		reasonId,
	};
	return (
		<section
			aria-label="Exchange"
			className="space-y-4 rounded-2xl bg-card p-3 shadow-sm"
			data-swap-card={`${pair.pay}-${pair.get}`}
		>
			<div>
				<SwapSide
					{...side}
					balance={balanceOf(pair.pay)}
					onMax={
						pair.pay === "gems" && quote.max > 0
							? () => onRaw(String(quote.max))
							: null
					}
					side="pay"
				/>
				<div className="relative z-10 -my-4 flex justify-center">
					<FlipButton offered={offered} onPair={onPair} pair={pair} />
				</div>
				<SwapSide
					{...side}
					balance={balanceOf(pair.get)}
					onMax={null}
					side="get"
				/>
			</div>
			<Choices facts={facts} onRaw={onRaw} pair={pair} quote={quote} />
			{children(reasonId)}
		</section>
	);
}
