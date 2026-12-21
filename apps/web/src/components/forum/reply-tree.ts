/*
 * Reply branches of a forum comment (#224). The API sends every reply under a
 * top-level comment in one flat list, oldest first; `inReplyTo` says which
 * reply each one answers. Plain functions (unit-tested).
 */
import type { CommentItem } from "./types";

/** Reply levels indented under a top-level comment; deeper ones get a link. */
export const REPLY_DEPTH = 4;

/** The address query that opens one branch on its own ("Continue thread"). */
export const FOCUS_PARAM = "reply";

export interface ReplyNode {
	children: ReplyNode[];
	comment: CommentItem;
}

/**
 * The tree of a top-level comment's replies. A reply whose comment is gone
 * (deleted, folded away or not loaded) hangs from the top-level comment.
 */
export function replyTree(replies: readonly CommentItem[]): ReplyNode[] {
	const nodes = new Map<string, ReplyNode>();
	const roots: ReplyNode[] = [];
	for (const comment of replies) {
		const node: ReplyNode = { children: [], comment };
		// Only an earlier reply can be a parent, so a bad loop cannot form.
		const parent = comment.inReplyTo ? nodes.get(comment.inReplyTo) : null;
		(parent ? parent.children : roots).push(node);
		nodes.set(comment.id, node);
	}
	return roots;
}

/** How many replies sit under `nodes`, at every depth. */
export const countReplies = (nodes: readonly ReplyNode[]): number =>
	nodes.reduce((n, node) => n + 1 + countReplies(node.children), 0);

/**
 * The branch of `id` among loaded top-level comments: the comment and its
 * replies as a tree, or null when it is not there.
 */
export function findBranch(
	items: readonly CommentItem[],
	id: string
): ReplyNode | null {
	for (const top of items) {
		const children = replyTree(top.replies);
		if (top.id === id) {
			return { children, comment: top };
		}
		const found = findNode(children, id);
		if (found) {
			return found;
		}
	}
	return null;
}

function findNode(nodes: readonly ReplyNode[], id: string): ReplyNode | null {
	for (const node of nodes) {
		if (node.comment.id === id) {
			return node;
		}
		const found = findNode(node.children, id);
		if (found) {
			return found;
		}
	}
	return null;
}
