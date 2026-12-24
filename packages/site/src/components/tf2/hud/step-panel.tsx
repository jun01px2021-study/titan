"use client";

// One step of the builder: a numbered panel of its own on a page that shows
// them all, or the content of its tab where they are tabs (the launcher,
// whose window has a fixed height).

import { createContext, type ReactNode, useContext } from "react";

import { SfmStep } from "../sfm/sfm-step";

/** Whether the steps are tabs. */
export const StepsAsTabs = createContext(false);

export function StepPanel({
	children,
	n,
	title,
}: {
	children: ReactNode;
	n: number;
	title: string;
}) {
	const tabbed = useContext(StepsAsTabs);
	const content = <div className="@container space-y-3">{children}</div>;
	return tabbed ? (
		content
	) : (
		<SfmStep n={n} title={title}>
			{content}
		</SfmStep>
	);
}
