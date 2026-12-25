"use client";

import { useContext } from "react";

import { RouteDialogContext } from "./context";

/** The shape of the page the dialog opens; nothing outside of it. */
export function RouteDialogSkeleton() {
	return useContext(RouteDialogContext)?.skeleton ?? null;
}
