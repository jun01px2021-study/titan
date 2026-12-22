import { ResizeHandle } from "@hype/ui/components/resize-handle";

import { SIDEBAR_MIN } from "../lib/sidebar-width";
import type { ResizableSidebar } from "../lib/use-resizable-sidebar";

/** The sidebar's right edge (@hype/ui's ResizeHandle, as on the chat page). */
export function SidebarResizeHandle({
	controls,
	sidebar,
}: {
	/** Id of the sidebar element. */
	controls: string;
	sidebar: ResizableSidebar;
}) {
	return (
		<ResizeHandle
			controls={controls}
			dragging={sidebar.dragging}
			handlers={sidebar.handlers}
			label="Resize sidebar"
			max={sidebar.max}
			min={SIDEBAR_MIN}
			width={sidebar.width}
		/>
	);
}
