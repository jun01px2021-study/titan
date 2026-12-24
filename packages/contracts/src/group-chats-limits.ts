/**
 * Numbers of guild and group chats (#1964) without zod, for client bundles
 * (`@hype/contracts/group-chats` re-exports them next to its schemas).
 * Message length and messages per page are those of private messages.
 */

/** Players in a group, its owner and open invites included. */
export const GROUP_CHAT_MAX_MEMBERS = 20;
/** Groups one player can be in. */
export const GROUP_CHATS_PER_PLAYER = 50;
/** Groups one player can start in an hour. */
export const NEW_GROUP_CHATS_PER_HOUR = 5;
/** Players one player can add or invite to groups in an hour. */
export const GROUP_CHAT_ADDS_PER_HOUR = 60;
/** Messages one player can send in a minute, all their chats together. */
export const GROUP_MESSAGES_PER_MINUTE = 20;

export const GROUP_CHAT_NAME_MIN = 2;
export const GROUP_CHAT_NAME_MAX = 40;

/** Unread messages are counted up to here ("99+"). */
export const GROUP_CHAT_UNREAD_MAX = 100;
/** Days before a player who declined can be asked into the same group again. */
export const GROUP_CHAT_DECLINE_DAYS = 30;
/** Days the time somebody read a message is kept. */
export const GROUP_CHAT_READ_DAYS = 90;
/** Messages shown to staff before and after a reported one. */
export const GROUP_MESSAGE_REPORT_CONTEXT = 3;
