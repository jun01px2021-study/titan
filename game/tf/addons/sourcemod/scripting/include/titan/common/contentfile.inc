// Is a content file on this server?
#if defined _titan_common_contentfile_included
 #endinput
#endif
#define _titan_common_contentfile_included

#include <sourcemod>

/** The folder under tf/ setup-defaults.sh puts the default Titan content in (titantf/titan#53). */
#define CONTENT_DEFAULTS_DIR "custom/titan-defaults/"

/**
 * True when the server has `path` (relative to tf/). Checks the real files first,
 * case-sensitive as written (tf/<path>, then tf/custom/titan-defaults/<path>),
 * then the Valve file system (VPKs and the other custom folders). Linux srcds
 * lowercases relative paths there, so FileExists(path, true) alone never sees a
 * mixed-case file such as Titan2/... (#53, #1435).
 */
stock bool Titan_ServerHasFile(const char[] path)
{
	if (FileExists(path))
	{
		return true;
	}
	char onDisk[PLATFORM_MAX_PATH];
	FormatEx(onDisk, sizeof(onDisk), "%s%s", CONTENT_DEFAULTS_DIR, path);
	return FileExists(onDisk) || FileExists(path, true);
}
