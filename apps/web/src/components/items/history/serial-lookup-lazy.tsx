"use client";

import dynamic from "next/dynamic";

/**
 * "Look up a serial" at the foot of an item's page: in the page's HTML as
 * ever, its form code in a chunk of its own, after the item.
 */
export const SerialLookupLazy = dynamic(() =>
	import("./serial-lookup").then((module) => module.SerialLookup)
);
