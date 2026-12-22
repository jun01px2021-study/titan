"use client";

import { CommunityWidget } from "@/components/community/community-widget";

import { useHomeWidgets } from "../home-widgets-provider";

/** This week's community contract (#1407): the goal, your place and reward. */
export function CommunityContractWidget() {
	const { signedIn } = useHomeWidgets();
	return <CommunityWidget signedIn={signedIn} />;
}
