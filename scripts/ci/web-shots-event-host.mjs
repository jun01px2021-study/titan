// Test data of comments on an event (#400) for the Web shots workflow, the set
// "event-host" of web-shots-fixtures.mjs, on /events/6b17f60fc0fdef37b6a6fdbb
// ("refetch" first). Two made-up players write there: the event's host, whose
// comments carry the Host tag, and a visitor.

const EVENT = "6b17f60fc0fdef37b6a6fdbb";
const AT = "2026-12-24T09:00:00.000Z";

/** A made-up id: 24 hex digits that no row on titan.tf has. */
const idOf = (number) => String(number).padStart(24, "0");

const author = (number, name, look) => ({
	avatar: "",
	badge: null,
	birthday: false,
	flair: null,
	id: `test-player-${number}`,
	legacyId: null,
	level: 12,
	name,
	nameColor: "",
	plus: false,
	role: "user",
	steamId: "0",
	username: null,
	...look,
});
const HOST = author(1, "Test Host", {
	badge: { kind: "admin", label: "Admin" },
	contributor: { repos: [{ commits: 12, repo: "titantf/titan" }] },
	guild: { color: "#3b82f6", emblem: "star", name: "Test Guild", tag: "TEST" },
	nameColor: "47FFAF",
});
const VISITOR = author(2, "Test Visitor", { nameColor: "FFB347" });

const comment = (number, writer, message, replyTo = null) => ({
	author: writer,
	byHost: writer === HOST,
	byPostAuthor: writer === HOST,
	canDelete: false,
	canReport: false,
	createdAt: AT,
	html: `<p>${message}</p>`,
	id: idOf(number),
	inReplyTo: replyTo,
	likeCount: 0,
	liked: false,
	likedByPostAuthor: false,
	message,
	postId: idOf(100),
	replyTo,
});

export const eventHost = () => ({
	reads: {
		[`/api/social/pages/event/${EVENT}/comments`]: (live) => ({
			...live,
			items: [
				comment(1, HOST, "Test comment by the host"),
				comment(2, VISITOR, "Test comment by a visitor"),
				comment(3, HOST, "Test reply by the host", idOf(2)),
			],
		}),
	},
	writes: [],
});
