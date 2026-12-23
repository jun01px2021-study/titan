"use client";

import dynamic from "next/dynamic";

/**
 * The bar under a theme being tried on (#1616). Only the owner of a profile
 * gets it and it brings shop code, so it is a chunk of its own: other
 * profile views never load it.
 */
export const ThemeTryBarLazy = dynamic(
	() => import("./theme-try-bar").then((m) => m.ThemeTryBar),
	{ ssr: false }
);
