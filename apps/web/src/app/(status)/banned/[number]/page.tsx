import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BannedScreen } from "@/components/core/banned-screen";
import { parseRouteNumber } from "@/lib/route-params";

export const metadata: Metadata = { title: "Ban appeal" };

/** One of the player's own ban appeals (#1629). */
export default async function BanAppealPage({
	params,
	searchParams,
}: {
	params: Promise<{ number: string }>;
	searchParams: Promise<{ ban?: string }>;
}) {
	const number = parseRouteNumber((await params).number);
	if (!number) {
		notFound();
	}
	const { ban } = await searchParams;
	return <BannedScreen ban={ban} number={number} />;
}
