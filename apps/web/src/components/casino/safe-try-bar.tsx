import { Button, buttonVariants } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { cn } from "@hype/ui/lib/utils";
import { CreditsIcon, LuckyCoinsIcon } from "@/components/core/currency-icon";
import { Credits, Num } from "@/components/core/num";
import { SteamIcon } from "@/components/site/steam-sign-in-button";
import { steamSignInUrl } from "@/lib/steam-sign-in";
import { countLabel } from "./format";
import type { TryButtonView } from "./safe-code-entry";

const SHAPE = "h-16 min-w-0 flex-col gap-0.5 rounded-xl px-3 text-base";

function Cost({ coins }: { coins: number }) {
	return (
		<span className="flex items-center gap-1 text-sm">
			<LuckyCoinsIcon className="size-4" />
			{countLabel(coins, "lucky coin", "lucky coins")}
		</span>
	);
}

/** Send the code for its cost, with what it can win right beside it. */
export function TryBar({
	busy,
	button,
	cost,
	luckycoins,
	pot,
	signedIn,
}: {
	busy: boolean;
	button: TryButtonView;
	cost: number;
	luckycoins: number;
	pot: number;
	signedIn: boolean;
}) {
	return (
		<div className="space-y-2">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
				{signedIn ? (
					<Button
						className={cn(SHAPE, "aria-disabled:opacity-100")}
						disabled={!button.ready}
						type="submit"
						variant={button.ready ? "default" : "secondary"}
					>
						<span className="flex items-center gap-2 tabular-nums">
							{busy ? <Spinner /> : null}
							{button.label}
						</span>
						<Cost coins={cost} />
					</Button>
				) : (
					<a
						className={cn(buttonVariants(), SHAPE)}
						href={steamSignInUrl("/arcade/breakthesafe")}
					>
						<span className="flex items-center gap-2">
							<SteamIcon className="size-4" />
							Sign in to try
						</span>
						<Cost coins={cost} />
					</a>
				)}
				<p className="text-right">
					<span className="block text-muted-foreground text-sm">Prize</span>
					<span className="flex items-center gap-1.5 font-semibold text-2xl text-success tabular-nums">
						<CreditsIcon className="size-6" />
						<Credits cents={pot} />
						<span className="sr-only"> credits</span>
					</span>
				</p>
			</div>
			{signedIn ? (
				<p className="text-muted-foreground text-sm tabular-nums">
					You have <Num value={luckycoins} />{" "}
					{luckycoins === 1 ? "lucky coin" : "lucky coins"}.
				</p>
			) : null}
		</div>
	);
}
