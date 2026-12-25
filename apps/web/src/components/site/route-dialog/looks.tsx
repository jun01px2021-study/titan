"use client";

import type { ComponentType } from "react";

import {
	SuggestSkeleton,
	VoteSkeleton,
	WeaponSkeleton,
} from "@/components/balance/dialog-skeletons";

import type { DialogRoute } from "./routes";

interface DialogLook {
	/** The page's shape while it loads. */
	Skeleton: ComponentType;
	/** What kind of page it is; its own title is in the page. */
	title: string;
	/** On a desktop; a phone has the drawer. */
	width: string;
}

const WIDE = "sm:max-w-5xl";

export const DIALOG_LOOKS: Record<DialogRoute, DialogLook> = {
	"/workshop/balance/[id]": {
		Skeleton: VoteSkeleton,
		title: "Vote",
		width: WIDE,
	},
	"/workshop/balance/[id]/edit": {
		Skeleton: SuggestSkeleton,
		title: "Vote",
		width: WIDE,
	},
	"/workshop/balance/new/[[...pick]]": {
		Skeleton: SuggestSkeleton,
		title: "New vote",
		width: WIDE,
	},
	"/workshop/balance/weapon/[list]/[id]": {
		Skeleton: WeaponSkeleton,
		title: "Weapon",
		width: WIDE,
	},
};
