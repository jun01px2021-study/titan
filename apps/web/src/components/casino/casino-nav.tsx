"use client";

import type { NewsSection } from "@hype/contracts/whats-new";

import { SectionCount } from "@/components/site/section-count";
import { SubNav } from "@/components/site/sub-nav";

/** Sub-navigation for an arcade game (play / history / fair): the site's SubNav. */
export function CasinoSubNav({
	links,
}: {
	/** `sections`: the news the page behind the link shows (#1869). */
	links: { href: string; label: string; sections?: NewsSection[] }[];
}) {
	return (
		<SubNav
			items={links.map((link) => ({
				exact: true,
				href: link.href,
				title: link.sections ? (
					<>
						{link.label}
						<SectionCount className="ml-1.5" sections={link.sections} />
					</>
				) : (
					link.label
				),
			}))}
			label="Game"
		/>
	);
}
