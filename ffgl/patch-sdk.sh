#!/bin/bash
# Resolume may still ask a plugin about its parameters (from another thread) at the very moment the plugin is being closed,
# for example when you switch decks. The SDK frees the plugin at once, and the question then reads freed memory and crashes
# Resolume. This keeps a closed plugin in memory for half a minute, and the one the questions go to for as long as the
# file is loaded. Run by every job in .github/workflows/ffgl.yml. usage: ffgl/patch-sdk.sh <path to FFGL SDK>
set -e
F="$1/source/lib/ffgl/FFGL.cpp"
grep -q lpRetire "$F" && exit 0
perl -0777 -pi -e '
s/delete s_pPrototype;\s*s_pPrototype = NULL;/\/\/ lpRetire: stays, another thread may be using it/;
s/(\n\s*)delete p;/$1lpRetire( p );/;
s/(static CFFGLPlugin\* s_pPrototype[^\n]*\n)/$1#include <chrono>
#include <mutex>
#include <vector>
static void lpRetire( CFFGLPlugin* plugin )
{
	struct Old { CFFGLPlugin* plugin; std::chrono::steady_clock::time_point when; };
	static std::mutex& lock = *new std::mutex; static std::vector< Old >& waiting = *new std::vector< Old >;
	const auto now = std::chrono::steady_clock::now(); std::lock_guard< std::mutex > hold( lock );
	for( size_t i = 0; i < waiting.size(); )
		if( now - waiting[ i ].when > std::chrono::seconds( 30 ) ){ delete waiting[ i ].plugin; waiting.erase( waiting.begin() + i ); } else ++i;
	waiting.push_back( { plugin, now } );
}
/;' "$F"
[ "$(grep -c 'lpRetire' "$F")" = 3 ] || { echo "the SDK has changed: patch-sdk.sh no longer fits"; exit 1; }
