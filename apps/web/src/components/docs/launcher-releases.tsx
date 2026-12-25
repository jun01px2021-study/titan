import { cache } from "react";

import { launcherReleases } from "../../../../fumadocs/src/lib/launcher-notes";
import "@/docs.css";

const readReleases = cache(launcherReleases);

/**
 * `<LauncherReleases />` in the docs: every version of Titan Launcher with
 * what changed in it, newest first. Each version has its own address
 * (`#v0.2.33`), as the headings of the text do.
 */
export function LauncherReleases() {
	return readReleases().map(({ notes, version }) => (
		<section key={version}>
			<h2
				className="group/heading scroll-mt-20 lg:scroll-mt-8"
				id={`v${version}`}
			>
				{version}
				<a
					aria-label={`Link to version ${version}`}
					className="docs-anchor"
					href={`#v${version}`}
				>
					#
				</a>
			</h2>
			<ul>
				{notes.map(({ details, text }) => (
					<li key={text}>
						{text}
						{details.length > 0 ? (
							<ul>
								{details.map((detail) => (
									<li key={detail}>{detail}</li>
								))}
							</ul>
						) : null}
					</li>
				))}
			</ul>
		</section>
	));
}
