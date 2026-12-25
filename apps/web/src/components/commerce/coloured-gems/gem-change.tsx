"use client";

// "Change colour" (#184) on the same box as the Bank's Exchange (#2026): the
// four colours are its pairs, three gems for one, and never back into gems.

import {
	COLOURED_GEM_CHANGE_RATE,
	COLOURED_GEMS,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemChange,
	ColouredGemChangeInput,
	ColouredGemSummary,
} from "@hype/contracts/coloured-gems";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { SectionTitle } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { pairKey } from "../swap/pairs";
import { assetText, type SwapQuote } from "../swap/quote";
import { SwapButton } from "../swap/swap-button";
import { SwapCard } from "../swap/swap-card";
import { SwapRows } from "../swap/swap-details";
import {
	COLOUR_PAIRS,
	type ColourPair,
	colourChoices,
	colourQuote,
	gemBalances,
	gemsOf,
} from "./gem-math";
import { useRefreshColouredGems } from "./use-coloured-gems";

function useChange(onDone: () => void) {
	const refresh = useRefreshColouredGems();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (body: ColouredGemChangeInput) =>
			api.post<ColouredGemChange>("/api/commerce/coloured-gems/change", body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			refresh();
		},
		onSuccess: (res, { from, to }) => {
			attempt.reset();
			toast.success(
				`${assetText(COLOURED_GEMS[from].currency, res.spent)} changed into ${assetText(COLOURED_GEMS[to].currency, res.got)}.`
			);
			onDone();
			refresh();
		},
	});
}

/** The main button, and the question before the gems change. */
function ChangeAction({
	onDone,
	pair: { from, get, pay, to },
	quote,
	reasonId,
}: {
	onDone: () => void;
	pair: ColourPair;
	quote: SwapQuote;
	reasonId: string;
}) {
	const [asking, setAsking] = useState(false);
	const change = useChange(onDone);
	return (
		<>
			<SwapButton
				busy={change.isPending}
				onClick={() => setAsking(true)}
				quote={quote}
				reasonId={reasonId}
			>
				Change colour
			</SwapButton>
			<ConfirmDialog
				confirmLabel="Change"
				description={`You pay ${assetText(pay, quote.pay)}. This cannot be undone.`}
				onConfirm={() => change.mutate({ amount: quote.get, from, to })}
				onOpenChange={setAsking}
				open={asking}
				title={`Get ${assetText(get, quote.get)}?`}
			/>
		</>
	);
}

/** Gems of one colour into another, on the Exchange's own box. */
export function GemChange({ summary }: { summary: ColouredGemSummary }) {
	const titleId = useId();
	const [key, setKey] = useState("");
	// Kept for each two colours, as on the Exchange.
	const [amounts, setAmounts] = useState<Record<string, string>>({});
	const pair =
		COLOUR_PAIRS.find((each) => pairKey(each) === key) ?? COLOUR_PAIRS[0];
	if (!pair) {
		return null;
	}
	const { get, pay } = pair;
	const shown = pairKey(pair);
	const raw = amounts[shown] ?? "";
	const { balance } = gemsOf(summary, pair.from);
	const quote = colourQuote(pair, raw, balance);
	return (
		<section aria-labelledby={titleId} className="max-w-xl space-y-3">
			<SectionTitle id={titleId}>Change colour</SectionTitle>
			<SwapCard
				balances={gemBalances(summary)}
				choices={colourChoices(quote.max)}
				label="Change colour"
				offered={COLOUR_PAIRS}
				onPair={(next) => setKey(pairKey(next))}
				onRaw={(next) => setAmounts((all) => ({ ...all, [shown]: next }))}
				pair={pair}
				quote={quote}
				raw={raw}
			>
				{(reasonId) => (
					<>
						<SwapRows
							rows={[
								{
									label: "Rate",
									value: (
										<>
											<CurrencyAmount
												amount={COLOURED_GEM_CHANGE_RATE}
												currency={pay}
											/>{" "}
											= <CurrencyAmount amount={1} currency={get} />
										</>
									),
								},
								{
									label: "Left after",
									value: (
										<CurrencyAmount
											amount={quote.ready ? balance - quote.pay : balance}
											currency={pay}
										/>
									),
								},
								{ label: "Daily limits", value: "Does not count" },
							]}
						/>
						<ChangeAction
							onDone={() => setAmounts({})}
							pair={pair}
							quote={quote}
							reasonId={reasonId}
						/>
					</>
				)}
			</SwapCard>
		</section>
	);
}
