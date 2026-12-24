// The badge pictures of the player card come from the site's own address in the
// launcher, where a bare path finds nothing (#1834).
import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { StaffLevelBadge } from "@/components/progression/staff-level-badge";
import { platform, setPlatform } from "@/lib/platform";

const site = platform();
afterEach(() => setPlatform(site));

const badges = () =>
	renderToStaticMarkup(
		<>
			<StaffLevelBadge kind="admin" level={4} rank="recruit" />
			<StaffLevelBadge kind="contributor" level={5} />
			<StaffLevelBadge kind="donor" level={1} />
		</>
	);

const PICTURE = /<image[^>]* href="([^"]+)"/g;
const pictures = () => [...badges().matchAll(PICTURE)].map(([, href]) => href);

test("team, contributor and donor badges load from the site in the launcher", () => {
	const paths = pictures();
	expect(paths).toEqual([
		"/level-badges/admin-recruit.svg",
		"/level-badges/contributor-5.svg",
		"/level-badges/donor-1.svg",
	]);
	setPlatform({ ...site, art: (path) => `https://titan.tf${path}` });
	expect(pictures()).toEqual(paths.map((path) => `https://titan.tf${path}`));
});
