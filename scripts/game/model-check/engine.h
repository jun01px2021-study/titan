// The game's own parts, loaded by hand, and what they say (model-check.cpp).
#pragma once
#include <windows.h>
#undef GetObject
#include <algorithm>
#include <float.h>
#include <math.h>
#include <stdio.h>
#include <string>
#include <vector>
#include "tier0/platform.h"
#include "tier0/dbg.h"
#include "tier0/icommandline.h"
#include "tier1/interface.h"
#include "tier1/convar.h"
#include "appframework/IAppSystem.h"
#include "mathlib/mathlib.h"
#include "mathlib/vmatrix.h"
#include "icvar.h"
#include "filesystem.h"
#include "studio.h"
#include "materialsystem/imaterialsystem.h"
#include "materialsystem/imaterial.h"
#include "materialsystem/imaterialvar.h"
#include "materialsystem/itexture.h"
#include "materialsystem/materialsystem_config.h"
#include "istudiorender.h"
#include "datacache/idatacache.h"
#include "datacache/imdlcache.h"
#include "vphysics_interface.h"
#include "jigglebones.h"

static std::vector<HMODULE> s_modules;
static std::vector<IAppSystem *> s_systems;
static std::string s_ours; // the model's folder and name without ".mdl": a message with it is about our files
static int s_bad;
static int s_refusals;

static void Say( const char *kind, const char *fmt, ... )
{
	char text[2048];
	va_list args;
	va_start( args, fmt );
	vsnprintf( text, sizeof( text ), fmt, args );
	va_end( args );
	printf( "%s %s\n", kind, text );
	fflush( stdout );
}

static bool Check( bool good, const char *fmt, ... )
{
	char text[2048];
	va_list args;
	va_start( args, fmt );
	vsnprintf( text, sizeof( text ), fmt, args );
	va_end( args );
	Say( good ? "ok" : "BAD", "%s", text );
	if ( !good )
		s_bad++;
	return good;
}

// Every message of the game's parts. One that names our files is a failure, whatever it says.
static SpewRetval_t Heard( SpewType_t type, const tchar *message )
{
	std::string line( message );
	while ( !line.empty() && ( line.back() == '\n' || line.back() == '\r' ) )
		line.pop_back();
	if ( line.empty() )
		return SPEW_CONTINUE;
	std::string low( line );
	for ( char &c : low )
		c = c == '\\' ? '/' : (char)tolower( (unsigned char)c );
	const bool damaged = low.find( "damaged" ) != std::string::npos; // the copy that must be refused (check.py)
	const bool ours = !damaged && low.find( s_ours ) != std::string::npos;
	Say( "engine", "[%d] %s", (int)type, line.c_str() );
	if ( damaged )
		s_refusals++;
	if ( ours )
		Check( false, "the game said this about our files: %s", line.c_str() );
	if ( type == SPEW_ERROR )
	{
		Check( false, "the game stopped with an error: %s", line.c_str() );
		fflush( stdout );
		TerminateProcess( GetCurrentProcess(), 3 );
	}
	return SPEW_CONTINUE;
}

// The parts find each other through this, as in the game: first what the running parts offer, then what a DLL offers.
static void *Factory( const char *name, int *result )
{
	void *found = nullptr;
	for ( size_t i = 0; i < s_systems.size() && !found; i++ )
		found = s_systems[i]->QueryInterface( name );
	for ( size_t i = 0; i < s_modules.size() && !found; i++ )
	{
		CreateInterfaceFn make = (CreateInterfaceFn)GetProcAddress( s_modules[i], "CreateInterface" );
		if ( make )
			found = make( name, nullptr );
	}
	if ( result )
		*result = found ? 0 : 1;
	return found;
}

static HMODULE Load( const char *dll )
{
	HMODULE module = LoadLibraryA( dll );
	if ( !module )
	{
		Check( false, "Windows could not load %s (error %lu)", dll, GetLastError() );
		exit( 2 );
	}
	s_modules.push_back( module );
	return module;
}

template <class T> static T *Part( const char *name )
{
	T *part = nullptr;
	for ( size_t i = 0; i < s_modules.size() && !part; i++ )
	{
		CreateInterfaceFn make = (CreateInterfaceFn)GetProcAddress( s_modules[i], "CreateInterface" );
		if ( make )
			part = (T *)make( name, nullptr );
	}
	if ( !part )
	{
		Check( false, "no part of the game offers %s", name );
		exit( 2 );
	}
	return part;
}

static IFileSystem *s_files;
static IMaterialSystem *s_materials;
static IStudioRender *s_render;
static IMDLCache *s_models;
