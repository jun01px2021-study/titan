import type { ResizeHandleHandlers } from "@hype/ui/hooks/use-resize-handle";
import { cn } from "@hype/ui/lib/utils";

/**
 * The line that lights up: 2 px on hover, 4 px and brand-coloured on keyboard
 * focus and while dragging, in the middle of the grab strip.
 */
const HANDLE =
	"absolute inset-y-0 z-10 cursor-col-resize touch-none select-none outline-none after:absolute after:inset-0 after:mx-auto after:w-[2px] after:rounded-full after:transition-colors after:duration-100 hover:after:bg-foreground/22 focus-visible:after:w-[4px] focus-visible:after:bg-brand data-dragging:after:w-[4px] data-dragging:after:bg-brand";

/** A touch screen has no hover: a wider strip with a short grip in it. */
const GRIP =
	"pointer-coarse:w-7 pointer-coarse:before:absolute pointer-coarse:before:inset-0 pointer-coarse:before:m-auto pointer-coarse:before:h-10 pointer-coarse:before:w-1 pointer-coarse:before:rounded-full pointer-coarse:before:bg-foreground/22";

const PLACEMENT = {
	/** Over the pane's right edge. */
	edge: "-right-[4px] w-[8px]",
	/**
	 * In the 12 px gap between two panes, clear of the list's scrollbar.
	 */
	gap: `-right-3 w-3 pointer-coarse:-right-5 ${GRIP}`,
	/** Where the page's own class puts it. */
	own: `w-[8px] ${GRIP}`,
} as const;

/**
 * The right edge of a pane: drag to resize, arrow keys (Shift for bigger
 * steps), Home and End for the limits, Enter, a double click or a double tap
 * for the default width. The pane is its `relative` parent; the behaviour is
 * hooks/use-resize-handle.ts.
 */
export function ResizeHandle({
	className,
	controls,
	dragging,
	handlers,
	label,
	max,
	min,
	placement = "edge",
	width,
}: {
	className?: string;
	/** Id of the pane. */
	controls: string;
	dragging: boolean;
	handlers: ResizeHandleHandlers;
	/** What it resizes, for a screen reader: "Resize sidebar". */
	label: string;
	max: number;
	min: number;
	placement?: keyof typeof PLACEMENT;
	width: number;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: an <hr> can't take focus or be dragged; a focusable separator is the ARIA window splitter pattern
		<div
			aria-controls={controls}
			aria-label={label}
			aria-orientation="vertical"
			aria-valuemax={max}
			aria-valuemin={min}
			aria-valuenow={width}
			className={cn(HANDLE, PLACEMENT[placement], className)}
			data-dragging={dragging || undefined}
			data-slot="resize-handle"
			role="separator"
			tabIndex={0}
			title="Drag to resize, double-click to reset"
			{...handlers}
		/>
	);
}
