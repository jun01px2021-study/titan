import type { PokerOptions } from "@hype/contracts/poker-rules";
import { Button } from "@hype/ui/components/button";
import { Slider } from "@hype/ui/components/slider";
import { useState } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { TurnPart } from "../tables/turn-part";
import { raiseSteps, slideTo } from "./table-state";
import { raiseLabel } from "./words";

/** How much to raise. Nothing is sent before the last button. */
export function RaisePanel({
	busy,
	high,
	locked,
	onBack,
	onRaise,
	options,
	pot,
	step,
}: {
	busy: boolean;
	/** The highest bet of this betting round. */
	high: number;
	locked: boolean;
	onBack: () => void;
	onRaise: (to: number) => void;
	options: PokerOptions;
	/** Everything in the pots now. */
	pot: number;
	/** How far one move of the slider goes. */
	step: number;
}) {
	const [to, setTo] = useState(options.min);
	return (
		<TurnPart asked label={high === 0 ? "Your bet" : "Your raise"}>
			<div className="grid grid-cols-4 gap-1">
				{raiseSteps(options, high, pot).map((choice) => (
					<Button
						aria-pressed={to === choice.to}
						className="h-10 px-1 aria-pressed:bg-brand aria-pressed:text-brand-foreground"
						disabled={locked}
						key={choice.label}
						onClick={() => setTo(choice.to)}
						variant="outline"
					>
						{choice.label}
					</Button>
				))}
			</div>
			<Slider
				className="px-1.5 py-3"
				disabled={locked}
				max={options.max}
				min={options.min}
				onValueChange={(next) => {
					const [value = options.min] = Array.isArray(next) ? next : [next];
					setTo(slideTo(value, options, step));
				}}
				step={step}
				thumbLabel={high === 0 ? "Bet in lucky coins" : "Raise to lucky coins"}
				value={[to]}
			/>
			<div className="flex gap-2">
				<Button
					className="h-12 min-w-0 flex-1"
					disabled={busy}
					onClick={onBack}
					size="lg"
					variant="secondary"
				>
					Back
				</Button>
				<Button
					busy={busy}
					className="h-12 min-w-0 flex-2"
					disabled={locked}
					onClick={() => onRaise(to)}
					size="lg"
				>
					{raiseLabel(to, options, high)}{" "}
					<CurrencyAmount amount={to} currency="luckycoins" />
				</Button>
			</div>
		</TurnPart>
	);
}
