"use client";

// The right-click menu of an app that has its own (Titan Desktop, #568). The
// shared chats say which rows a chat or a message has and the app draws them;
// without a provider, on the website, the browser's own menu opens.
import { createContext, type MouseEventHandler, useContext } from "react";

export interface OwnMenuRow {
	/** Takes something away: drawn in the danger colour. */
	danger?: boolean;
	id: "copy" | "open" | "profile" | "reads" | "remove" | "report";
	label: string;
	run: () => void;
}

/** `rows` are built when the menu opens; the result is an `onContextMenu`. */
export type OwnMenu = (
	rows: () => OwnMenuRow[],
	title: string
) => MouseEventHandler;

const OwnMenuContext = createContext<OwnMenu | null>(null);

export const OwnMenuProvider = OwnMenuContext.Provider;

/** Null where the browser's own menu opens. */
export const useOwnMenu = () => useContext(OwnMenuContext);
