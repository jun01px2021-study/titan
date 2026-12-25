"use client";

import { ResizeHandle } from "@hype/ui/components/resize-handle";
// The provider module itself, not the sidebar barrel (see app/(site)/layout.tsx).
import { SidebarProvider } from "@hype/ui/components/sidebar/provider";
import type { ResizeHandleHandlers } from "@hype/ui/hooks/use-resize-handle";
import {
	type ComponentProps,
	type CSSProperties,
	createContext,
	useContext,
} from "react";

import { setRailKeptOpen, useRailKeptOpen } from "@/hooks/use-rail-kept-open";
import { RAIL_ID, useRailResize } from "@/hooks/use-rail-resize";
import { useRailRest } from "@/hooks/use-rail-rest";
import { useRailWidth } from "@/hooks/use-rail-width";
import { RAIL_DEFAULT, RAIL_LIMITS, railWidthCss } from "@/lib/rail-width";

const RailHandleContext = createContext<{
	dragging: boolean;
	handlers: ResizeHandleHandlers;
	width: number;
} | null>(null);

/**
 * The sidebar provider of the site and of the staff console, with its open
 * state bound to "Keep sidebar open" (use-rail-kept-open.ts): one saved
 * setting for both rails, so Ctrl/Cmd+B and the switch in the account menu
 * keep the rail open or close it to its icons, on the site and in the console
 * alike (#1333). Phones keep the provider's own drawer state.
 * The open rail's width is one saved choice for both too (#1820): it is
 * `--rail-chosen` here, over the rail, its room and the balance (src/rail.css),
 * and RailResizeHandle on the rail's edge changes it.
 * Until the pointer moves the rail does not open under it (use-rail-rest.ts),
 * so a page never jumps aside while it loads.
 * `keptOpen` and `savedWidth` are the layout's read of the cookies, for the
 * first HTML.
 */
export function RailSidebarProvider({
	keptOpen,
	savedWidth,
	...props
}: Omit<
	ComponentProps<typeof SidebarProvider>,
	"defaultOpen" | "onOpenChange" | "open" | "style"
> & { keptOpen: boolean; savedWidth: number | null }) {
	const open = useRailKeptOpen(keptOpen);
	const { drag, handle, shut, width } = useRailResize(useRailWidth(savedWidth));
	const rest = useRailRest();
	return (
		<RailHandleContext.Provider
			value={{ ...handle, width: width ?? RAIL_DEFAULT }}
		>
			<SidebarProvider
				{...props}
				data-rail-drag={drag}
				data-rail-rest={rest || undefined}
				data-rail-shut={(shut && !open) || undefined}
				onOpenChange={setRailKeptOpen}
				open={open}
				style={
					width === null
						? undefined
						: ({ "--rail-chosen": railWidthCss(width) } as CSSProperties)
				}
			/>
		</RailHandleContext.Provider>
	);
}

/**
 * The sidebar's edge: drag it, or use the arrow keys, to make the sidebar
 * wider or narrower; a double click gives the default back. The chat page's
 * channel list has the same handle. Goes in `rail-room`, after the rail.
 */
export function RailResizeHandle() {
	const handle = useContext(RailHandleContext);
	if (!handle) {
		return null;
	}
	return (
		<ResizeHandle
			className="rail-handle fixed z-30"
			controls={RAIL_ID}
			label="Resize sidebar"
			max={RAIL_LIMITS.max}
			min={RAIL_LIMITS.min}
			placement="own"
			{...handle}
		/>
	);
}
