import { ThemeDesigner } from "@/components/theme-designer/designer";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	description:
		"Make your own profile theme on titan.tf: your scene, your colors, a moving effect and the items you own.",
	noindex: true,
	path: "/theme",
	title: "Design your theme",
});

/** A Titan+ member's own profile theme (#1783). */
export default function ThemePage() {
	return <ThemeDesigner />;
}
