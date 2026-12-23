import type { Metadata } from "next";

import { ProfilePage, profileMetadata } from "@/components/social/profile-page";

interface Props {
	params: Promise<{ steamId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { steamId } = await params;
	return profileMetadata(steamId, "staff");
}

/** The Staff view of a staff member's profile (#1333), for staff and them. */
export default async function UserProfileStaffPage({ params }: Props) {
	const { steamId } = await params;
	return <ProfilePage place="staff" steamId={steamId} />;
}
