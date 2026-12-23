import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "patch");

export default function PatchesPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="patch" />;
}
