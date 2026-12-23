"use client";

// "Pay by trade" (the picker, the order and the manual desk) loads when its
// tab opens, not with the Bank's first load.

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

export const TradeTabLazy = dynamic(
	() => import("./trade-tab").then((m) => m.TradeTab),
	{ loading: () => <Skeleton className="h-64 w-full rounded-xl" /> }
);
