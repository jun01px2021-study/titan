import { normalizeQuality, qualityColor } from "@hype/contracts/items";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, LockIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { RewardState } from "./pass-look";
import "@/battlepass.css";

/**
 * A battle pass reward as a card (#1335): a frame in the item's rarity, a lit
 * stage for the art and a name plate with the rarity's word over the name.
 * Currency rewards show the amount large with its unit under it. Once paid it
 * gets a tick, newly reached a "New" chip, and a premium reward without
 * premium is greyed with a lock that says so on hover. Styles: `.bp-stub` in
 * battlepass-stubs.css. Decorative: the parent carries the words for screen
 * readers.
 */
export function RewardCard({
	art,
	name,
	amount,
	quality,
	state,
	size = "md",
	unlocking = false,
	delayMs = 0,
	className,
}: {
	art: ReactNode;
	name: ReactNode;
	/** A currency reward: its amount and unit, in place of the name. */
	amount?: { unit: string; value: string } | null;
	/** Item rarity, if any. */
	quality?: string | null;
	/** Undefined: plain, for a visitor who is not signed in. */
	state?: RewardState;
	size?: "md" | "lg";
	/** Plays the unlock (premium just bought). */
	unlocking?: boolean;
	delayMs?: number;
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn("bp-stub", className)}
			data-quality={quality ? "" : undefined}
			data-size={size}
			data-state={state}
			data-unlocking={unlocking ? "" : undefined}
			style={
				{
					"--bp-delay": `${delayMs}ms`,
					"--bp-rim": quality ? qualityColor(quality) : undefined,
				} as CSSProperties
			}
		>
			<span className="bp-stub-body">
				<span className="bp-stub-stage">
					<span className="bp-stub-art">{art}</span>
				</span>
				<span className="bp-stub-plate">
					{amount ? (
						<>
							<span className="bp-stub-amount">{amount.value}</span>
							<span className="bp-stub-word">{amount.unit}</span>
						</>
					) : (
						<>
							{quality ? (
								<span className="bp-stub-word">
									{normalizeQuality(quality) ?? "Common"}
								</span>
							) : null}
							<span className="bp-stub-name">{name}</span>
						</>
					)}
				</span>
			</span>
			{state === "claimed" ? (
				<span className="bp-stub-tick">
					<CheckIcon strokeWidth={3.5} />
				</span>
			) : null}
			{state === "claimable" ? <span className="bp-stub-new">New</span> : null}
			{state === "locked" ? (
				<span className="bp-stub-lock">
					<LockIcon strokeWidth={2.5} />
					<span className="bp-stub-lock-word">Premium</span>
				</span>
			) : null}
			{unlocking ? (
				<span className="bp-stub-unlock">
					<LockIcon strokeWidth={2.5} />
				</span>
			) : null}
		</span>
	);
}
