import type { UpdateCard } from "@hype/contracts/updates";
import { UPDATE_TYPE_LABEL } from "@hype/contracts/updates-limits";
import type { Route } from "next";
import Link from "next/link";

import { formatDayUtc } from "@/lib/format";

import { PATCH_NOTES, UPDATE_NAME } from "./legends-data";

/**
 * The update notes at the foot of the page, the way Valve closes a major
 * update: a plain list of every change, grouped, nothing dressed up. Above
 * them, the newest entries of the Updates hub (`feed`, the source of /updates
 * and the patch notes), so a note published on the site shows here by itself.
 */
export function LegendsNotes({ feed = [] }: { feed?: readonly UpdateCard[] }) {
	return (
		<section
			aria-labelledby="rotl-notes-title"
			className="rotl-notes"
			id="notes"
		>
			<div className="rotl-notes-inner">
				<p className="rotl-chapter-kicker">The fine print</p>
				<h2 className="rotl-notes-title" id="rotl-notes-title">
					{UPDATE_NAME} update notes
				</h2>
				{feed.length > 0 ? (
					<div className="rotl-notes-group rotl-notes-latest">
						<h3 className="rotl-notes-group-title" id="rotl-notes-latest">
							Latest notes
						</h3>
						<ul
							aria-labelledby="rotl-notes-latest"
							className="rotl-notes-list rotl-notes-latest-list"
						>
							{feed.map((entry) => (
								<li key={entry.id}>
									<span className="rotl-notes-latest-meta">
										{formatDayUtc(entry.date)} · {UPDATE_TYPE_LABEL[entry.type]}
									</span>
									<Link
										className="rotl-notes-latest-title"
										href={entry.href as Route}
									>
										{entry.title}
									</Link>
									{entry.summary ? (
										<span className="rotl-notes-latest-summary">
											{entry.summary}
										</span>
									) : null}
								</li>
							))}
						</ul>
						<Link className="rotl-notes-latest-all" href={"/updates" as Route}>
							All updates and patch notes
						</Link>
					</div>
				) : null}
				<div className="rotl-notes-grid">
					{PATCH_NOTES.map((g) => (
						<div className="rotl-notes-group" key={g.title}>
							<h3 className="rotl-notes-group-title">{g.title}</h3>
							<ul className="rotl-notes-list">
								{g.items.map((item) => (
									<li key={item}>{item}</li>
								))}
							</ul>
						</div>
					))}
				</div>
			</div>
		</section>
	);
}
