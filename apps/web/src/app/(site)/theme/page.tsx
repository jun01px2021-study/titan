import { ThemeDesigner } from "@/components/theme-designer/designer";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	description:
		"Make your own theme on titan.tf, for your profile and for the whole website: your scene, your colors, your fonts and a moving effect.",
	noindex: true,
	path: "/theme",
	title: "Design your theme",
});

/** A Titan+ member's own theme (#1783), for the profile and the website (#1947). */
export default function ThemePage() {
	return <ThemeDesigner />;
}
