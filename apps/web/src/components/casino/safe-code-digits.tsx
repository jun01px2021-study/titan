import { cn } from "@hype/ui/lib/utils";
import { padCode } from "./format";
import { WHEELS } from "./safe-code-entry";

const TONES = {
	muted: "bg-tint text-foreground",
	success: "bg-success/15 text-success",
	wrong: "bg-destructive/10 text-destructive",
} as const;

const SIZES = {
	default: "h-7 w-6 text-sm",
	lg: "h-9 w-6 text-lg",
	sm: "h-6 w-5 text-xs",
} as const;

/** A code as a row of four digit tiles, like the wheels it was entered on. */
export function CodeDigits({
	className,
	code,
	size = "default",
	tone = "muted",
}: {
	className?: string;
	code: number;
	size?: keyof typeof SIZES;
	tone?: keyof typeof TONES;
}) {
	const digits = padCode(code);
	return (
		<span className={cn("inline-flex shrink-0 gap-0.5", className)}>
			<span className="sr-only">{digits}</span>
			{WHEELS.map((wheel) => (
				<span
					aria-hidden="true"
					className={cn(
						"flex items-center justify-center rounded-md font-semibold tabular-nums",
						SIZES[size],
						TONES[tone]
					)}
					key={wheel}
				>
					{digits[wheel]}
				</span>
			))}
		</span>
	);
}
