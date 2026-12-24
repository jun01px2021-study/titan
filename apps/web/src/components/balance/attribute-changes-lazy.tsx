"use client";

// The same table for client components: the words of the attributes are a
// large list that then loads with the table, not with the page.
import dynamic from "next/dynamic";

export const AttributeChanges = dynamic(() =>
	import("./attribute-changes").then((m) => m.AttributeChanges)
);
