import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "update");

export default function NewsPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="update" />;
}
