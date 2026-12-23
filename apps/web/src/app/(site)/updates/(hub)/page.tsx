import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) => hubMetadata(props);

export default function UpdatesPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} />;
}
