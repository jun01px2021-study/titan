"use client";

// The same lists for client components: the words of the attributes are a
// large list that then loads with them, not with the page.
import dynamic from "next/dynamic";

export const AttributeChanges = dynamic(() =>
	import("./attribute-changes").then((m) => m.AttributeChanges)
);

export const WeaponStats = dynamic(() =>
	import("./weapon-stats").then((m) => m.WeaponStats)
);
