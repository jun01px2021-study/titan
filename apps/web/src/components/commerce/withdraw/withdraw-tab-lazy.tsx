"use client";

// The item picker and its tiles load when the Withdraw tab opens, not with the
// Bank's first load.

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

export const WithdrawTabLazy = dynamic(
	() => import("./withdraw-tab").then((m) => m.WithdrawTab),
	{ loading: () => <Skeleton className="h-64 w-full rounded-xl" /> }
);
