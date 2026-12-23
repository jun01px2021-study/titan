"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * The braille spinner (#101): ten dot patterns from the U+2800 block, the
 * same frames as the in-game loading panel's braille style (loading.inc).
 */
const BRAILLE_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const BRAILLE_FRAME_MS = 80;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeMotion(listener: () => void) {
	const query = window.matchMedia(REDUCED_MOTION);
	query.addEventListener("change", listener);
	const look = new MutationObserver(listener);
	look.observe(document.documentElement, {
		attributeFilter: ["data-lite", "data-quiet"],
		attributes: true,
	});
	return () => {
		query.removeEventListener("change", listener);
		look.disconnect();
	};
}

/** Reduced motion, or the site's quiet look or low performance mode
 * (`data-quiet` and `data-lite` on <html>). */
function useStill(): boolean {
	return useSyncExternalStore(
		subscribeMotion,
		() =>
			window.matchMedia(REDUCED_MOTION).matches ||
			document.documentElement.matches("[data-quiet], [data-lite]"),
		() => true
	);
}

/**
 * Text frames instead of an icon: one braille cell that steps through the
 * pattern, holding the first frame for reduced motion or the quiet look.
 * Screen readers hear the label ("Loading"), not the glyphs.
 */
function BrailleSpinner({
	className,
	...props
}: React.ComponentProps<"output">) {
	const still = useStill();
	const [frame, setFrame] = useState(0);
	useEffect(() => {
		if (still) {
			setFrame(0);
			return;
		}
		const timer = window.setInterval(
			() => setFrame((at) => (at + 1) % BRAILLE_FRAMES.length),
			BRAILLE_FRAME_MS
		);
		return () => window.clearInterval(timer);
	}, [still]);
	return (
		<output
			aria-label="Loading"
			className={cn(
				"inline-flex size-4 shrink-0 select-none items-center justify-center font-mono text-base leading-none",
				className
			)}
			data-slot="spinner"
			data-variant="braille"
			{...props}
		>
			<span aria-hidden="true">{BRAILLE_FRAMES[frame]}</span>
		</output>
	);
}

type IconSpinnerProps = React.ComponentProps<"svg"> & { variant?: "icon" };
type BrailleSpinnerProps = React.ComponentProps<"output"> & {
	variant: "braille";
};

/**
 * The loading indicator. `icon` (default): the turning circle. `braille`:
 * the braille text spinner, for a spot that reads as text (a search box, a
 * menu line).
 */
function Spinner(props: IconSpinnerProps | BrailleSpinnerProps) {
	if (props.variant === "braille") {
		const { variant: _braille, ...rest } = props;
		return <BrailleSpinner {...rest} />;
	}
	const { className, variant: _icon, ...rest } = props;
	return (
		<Loader2Icon
			aria-label="Loading"
			className={cn("size-4 animate-spin", className)}
			data-slot="spinner"
			role="status"
			{...rest}
		/>
	);
}

export { Spinner };
