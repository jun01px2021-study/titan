"use client";

import { hasRole } from "@hype/auth/role-rank";
import dynamic from "next/dynamic";

import { useMe } from "@/hooks/use-me";
import { roleOf } from "@/lib/staff-role";

const MapFeedbackList = dynamic(
	() => import("./map-feedback-list").then((m) => m.MapFeedbackList),
	// A boundary of its own: the page stays while this loads (#2081).
	{ loading: () => null }
);

/** What players wrote about the map with !feedback; only staff load it (#421). */
export function MapFeedback({ name }: { name: string }) {
	const { data: me } = useMe();
	if (!(me && hasRole(roleOf(me), "mod"))) {
		return null;
	}
	return <MapFeedbackList name={name} />;
}
