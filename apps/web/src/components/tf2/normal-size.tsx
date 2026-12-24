import { cn } from "@hype/ui/lib/utils";

/** The height of the same figure at normal size, as a line over the stage. */
export function NormalSize({
	className,
	label = "Normal size",
	labelClassName = "left-2",
	top,
}: {
	/** The colour of the line, to show on what is behind it. */
	className: string;
	label?: string;
	/** The side the label is on, clear of what stands in front of the line. */
	labelClassName?: string;
	/** How far down the stage it is, 0 to 1 (MercFigure's `normalTop`). */
	top: number;
}) {
	return (
		<div
			className={cn("absolute inset-x-0 border-t border-dashed", className)}
			data-normal-size=""
			style={{ top: `${top * 100}%` }}
		>
			<span
				className={cn(
					"absolute top-1 rounded-md bg-background/85 px-1.5 py-0.5 text-foreground text-xs",
					labelClassName
				)}
			>
				{label}
			</span>
		</div>
	);
}
