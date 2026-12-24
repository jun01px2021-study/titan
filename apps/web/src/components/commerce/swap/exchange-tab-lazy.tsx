"use client";

// The swap card and the trade panels load when the Exchange page opens, not
// with the Bank's first load.

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

export const ExchangeTabLazy = dynamic(
	() => import("./exchange-tab").then((m) => m.ExchangeTab),
	{
		loading: () => <Skeleton className="h-96 w-full max-w-xl rounded-2xl" />,
	}
);
