// Read by SourceMod's public/smsdk_ext.h when game/tests/plugin-cost.sh builds prof.cpp.
#ifndef _INCLUDE_SOURCEMOD_EXTENSION_CONFIG_H_
#define _INCLUDE_SOURCEMOD_EXTENSION_CONFIG_H_

#define SMEXT_CONF_NAME "Titan test: plugin cost"
#define SMEXT_CONF_DESCRIPTION "Times every call SourceMod makes into a plugin"
#define SMEXT_CONF_VERSION "1.0.0"
#define SMEXT_CONF_AUTHOR "Titan"
#define SMEXT_CONF_URL "https://titan.tf"
#define SMEXT_CONF_LOGTAG "PLUGINCOST"
#define SMEXT_CONF_LICENSE "GPL"
#define SMEXT_CONF_DATESTRING __DATE__

// The game library's symbols, for its script VM.
#define SMEXT_ENABLE_MEMUTILS

#define SMEXT_LINK(name) SDKExtension *g_pExtensionIface = name;

#endif
