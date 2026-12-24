"use client";

import dynamic from "next/dynamic";

/**
 * The week's cards as a chunk of their own: only members see them. They still
 * render on the server. The Guild tab's loading page draws its sample with them.
 */
export const PickedContracts = dynamic(() =>
	import("./picked-contracts").then((m) => m.PickedContracts)
);
