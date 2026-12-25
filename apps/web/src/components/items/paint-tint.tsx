"use client";

import { paintTintAt, parsePaintSpec } from "@hype/contracts/item-paint";
import { parseTitleGradient } from "@hype/contracts/title-gradient-spec";
import { type ReactNode, useId } from "react";

import { useLite } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";

const FUNCS = ["feFuncR", "feFuncG", "feFuncB"] as const;
const NOT_WORD = /\W/g;

/**
 * A painted trail's or backbling's picture (#309): its own colours multiplied
 * by the paint's, channel by channel, as the game's engine does it
 * (titan-effects/paint.sp). A gradient runs through its colours over the whole
 * picture; it stands on its first one in low performance mode and with
 * reduced motion.
 */
export function PaintTint({
	children,
	spec,
}: {
	children: ReactNode;
	spec: string;
}) {
	const id = `paint-${useId().replace(NOT_WORD, "")}`;
	const lite = useLite();
	const valid = parsePaintSpec(spec);
	if (!valid) {
		return children;
	}
	const gradient = parseTitleGradient(valid);
	// `lite` is null until the browser is known, so the server draws it still.
	const moves = gradient && lite === false && !prefersReducedMotion();
	const count = gradient?.stops.length ?? 1;
	// The colour at each stop, and the first again to close the loop.
	const stops = Array.from({ length: count + 1 }, (_, index) =>
		paintTintAt(valid, ((gradient?.period ?? 0) * index) / count)
	);
	return (
		<>
			<svg aria-hidden className="absolute size-0">
				<filter colorInterpolationFilters="sRGB" id={id}>
					<feComponentTransfer>
						{FUNCS.map((Func, channel) => {
							const slopes = stops.map((rgb) =>
								((rgb[channel] ?? 255) / 255).toFixed(3)
							);
							return (
								<Func key={Func} slope={slopes[0]} type="linear">
									{moves ? (
										<animate
											attributeName="slope"
											dur={`${gradient.period}s`}
											repeatCount="indefinite"
											values={slopes.join(";")}
										/>
									) : null}
								</Func>
							);
						})}
					</feComponentTransfer>
				</filter>
			</svg>
			<span className="block size-full" style={{ filter: `url(#${id})` }}>
				{children}
			</span>
		</>
	);
}
