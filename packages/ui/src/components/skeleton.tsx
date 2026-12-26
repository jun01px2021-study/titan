import { cn } from "cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				// In dark, muted is the colour of a window: the bars would not show.
				"motion-skeleton rounded-md bg-muted dark:bg-foreground/10",
				className
			)}
			data-slot="skeleton"
			{...props}
		/>
	);
}

export { Skeleton };
