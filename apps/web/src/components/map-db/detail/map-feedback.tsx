"use client";

import { hasRole } from "@hype/auth/role-rank";
import dynamic from "next/dynamic";

import { useMe } from "@/hooks/use-me";

const MapFeedbackList = dynamic(() =>
	import("./map-feedback-list").then((m) => m.MapFeedbackList)
);

/** What players wrote about the map with !feedback; only staff load it (#421). */
export function MapFeedback({ name }: { name: string }) {
	const { data: me } = useMe();
	if (!(me && hasRole(me.user.role, "mod"))) {
		return null;
	}
	return <MapFeedbackList name={name} />;
}
