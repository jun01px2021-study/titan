// The sidebar's width: the saved choice, clamped to the window, and the shared
// resize handle's drag, keys and double-click (components/
// sidebar-resize-handle.tsx). The saved width is read in the first render, so
// the sidebar paints at its saved width with no jump.
import {
	type ResizeHandleHandlers,
	useResizeHandle,
} from "@hype/ui/hooks/use-resize-handle";
import { useCallback, useEffect, useState } from "react";

import {
	clampSidebarWidth,
	isRailWindow,
	readSidebarWidth,
	SIDEBAR_DEFAULT,
	SIDEBAR_MIN,
	sidebarMaxFor,
	writeSidebarWidth,
} from "./sidebar-width";

function storage(): Storage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

function useWindowWidth() {
	const [width, setWidth] = useState(() => window.innerWidth);
	useEffect(() => {
		const onResize = () => setWidth(window.innerWidth);
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);
	return width;
}

export interface ResizableSidebar {
	dragging: boolean;
	handlers: ResizeHandleHandlers;
	/** The widest it may be in this window. */
	max: number;
	/** The window is too narrow for the full sidebar: show the icon rail. */
	rail: boolean;
	/** The full sidebar's width (the rail has its own, fixed width). */
	width: number;
}

export function useResizableSidebar(): ResizableSidebar {
	const windowWidth = useWindowWidth();
	// The width the player chose; shown clamped to the current window, so a
	// smaller window narrows the sidebar without losing the choice.
	const [preferred, setPreferred] = useState(() => {
		const saved = storage();
		return saved ? readSidebarWidth(saved) : SIDEBAR_DEFAULT;
	});
	const width = clampSidebarWidth(preferred, windowWidth);
	const max = sidebarMaxFor(windowWidth);

	const commit = useCallback((next: number) => {
		setPreferred(next);
		const saved = storage();
		if (saved) {
			writeSidebarWidth(saved, next);
		}
	}, []);

	const { dragging, handlers } = useResizeHandle({
		measure: () => ({ max, min: SIDEBAR_MIN, width }),
		onCommit: commit,
		onReset: () => commit(SIDEBAR_DEFAULT),
		onResize: setPreferred,
	});

	return {
		dragging,
		handlers,
		max,
		rail: isRailWindow(windowWidth),
		width,
	};
}
