"use client";

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

/**
 * The item picker is the heaviest part of the table: a chunk of its own, so
 * the page of a live trade stays inside the first-load budget (#535).
 */
export const TradeInventory = dynamic(
	() => import("./trade-inventory").then((m) => m.TradeInventory),
	{ loading: () => <Skeleton className="h-[36rem] rounded-2xl" /> }
);
