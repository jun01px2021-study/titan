import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "event");

export default function EventPostsPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="event" />;
}
