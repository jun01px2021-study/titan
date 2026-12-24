import { launcherReleases } from "@/lib/launcher-notes";

/** Every version of Titan Launcher with what changed in it, newest first. */
export function LauncherReleases() {
	return launcherReleases().map(({ notes, version }) => (
		<section key={version}>
			<h2 className="scroll-m-28" id={`v${version}`}>
				{version}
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
