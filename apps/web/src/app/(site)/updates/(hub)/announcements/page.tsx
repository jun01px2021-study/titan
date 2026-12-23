import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "announcement");

export default function AnnouncementsPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="announcement" />;
}
