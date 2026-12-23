import { cn } from "@hype/ui/lib/utils";
import { CurrencyText } from "@/components/core/currency-amount";
import { CodeDigits } from "./safe-code-digits";
import type { AttemptReport } from "./safe-report";

const FILLS = {
	muted: "bg-tint",
	success: "bg-success/10",
	wrong: "bg-destructive/10",
} as const;

const TITLES = {
	muted: "text-foreground",
	success: "text-success",
	wrong: "text-destructive",
} as const;

/**
 * The line over the wheels: what to do, then what the last try did. It keeps
 * its height, so an answer never pushes the wheels away under a finger.
 */
export function AttemptStatus({
	report,
	trying,
}: {
	report: AttemptReport | null;
	/** The code on its way to the server, null when none is. */
	trying: number | null;
}) {
	const shown: AttemptReport | null =
		trying === null
			? report
			: {
					code: trying,
					detail: null,
					title: "Turning the dial",
					tone: "muted",
				};
	return (
		<div
			aria-live="polite"
			className={cn(
				"flex min-h-20 items-center gap-3 rounded-xl px-3 py-2",
				FILLS[shown?.tone ?? "muted"]
			)}
			data-slot="safe-status"
			role="status"
		>
			{shown ? (
				<>
					<CodeDigits code={shown.code} size="lg" tone={shown.tone} />{" "}
					<div className="min-w-0">
						<p className={cn("font-semibold text-base", TITLES[shown.tone])}>
							{shown.title}
						</p>
						{shown.detail ? (
							<p className="text-pretty text-muted-foreground text-sm">
								<CurrencyText>{shown.detail}</CurrencyText>
							</p>
						) : null}
					</div>
				</>
			) : (
				<div>
					<p className="font-semibold text-base">Enter a 4-digit code</p>
					<p className="text-pretty text-muted-foreground text-sm">
						The right one opens the safe and wins the prize.
					</p>
				</div>
			)}
		</div>
	);
}
