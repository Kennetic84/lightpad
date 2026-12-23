#!/bin/bash
# Runs every plugin in a small Resolume-like host on Linux (Mesa, OpenGL 4.1 core): instantiate with defaults, beat
# info, audio spectrum, 120 frames. Fails if a plugin won't start, a frame fails, or the picture isn't changed at all.
# usage: ffgl/test/run.sh <path to FFGL SDK>
set -e
SDK=$(cd "$1" && pwd); HERE=$(cd "$(dirname "$0")" && pwd); SRC="$HERE/../src"; W=$(mktemp -d); cd "$W"
G="-DGLEW_NO_GLU -DGLEW_STATIC -I$SDK/source/lib -I$SDK/deps/glew-2.1.0/include -I$SRC"
LIBGL=$(ls /usr/lib/x86_64-linux-gnu/libGL.so.1)
g++ -std=c++17 -O1 -fPIC -c "$SDK/source/lib/FFGLSDK.cpp" $G -o sdk.o
for f in "$SRC"/*.cpp; do p=$(basename "$f" .cpp); g++ -std=c++17 -O1 -fPIC -c "$f" $G -o "$p.o"; done
nm -u sdk.o LP*.o | grep -o "__glew[A-Za-z0-9_]*" | sort -u > syms.txt
{ echo '// glew pointers, loaded from EGL'; while read s; do echo "void* $s = 0;"; done < syms.txt
  echo 'extern "C" void shim_load(void*(*gp)(const char*)){'; while read s; do echo "  $s = gp(\"gl${s:6}\");"; done < syms.txt; echo '}'; } > shim.cpp
g++ -fPIC -c shim.cpp -o shim.o
g++ -std=c++17 $G "$HERE/host.cpp" -o host "$LIBGL" -ldl
fail=0
# two parameters with the same name crash Resolume when it loads the plugin
for f in "$SRC"/*.cpp; do d=$(grep -o 'Set[A-Za-z]*ParamInfof\?( *P_[A-Z0-9_]*, *"[^"]*"' "$f" | sed 's/.*"\(.*\)"/\1/'; grep -q LP_PATTERN_PARAMS "$f" && printf 'Beat pattern\nBeat pattern length\n'; true)
  dup=$(echo "$d" | sort | uniq -d); if [ -n "$dup" ]; then echo "FAIL $(basename "$f"): duplicate parameter name: $dup"; fail=1; fi; done
for f in "$SRC"/*.cpp; do p=$(basename "$f" .cpp)
  g++ -shared -o "$p.so" "$p.o" sdk.o shim.o "$LIBGL"
  out=$(./host "./$p.so" "$p" 2>&1 || true)
  r=$(echo "$out" | grep RESULT || true)
  if [ -z "$r" ]; then echo "FAIL $p:"; echo "$out" | tail -3; fail=1; continue; fi
  d=$(echo "$r" | sed 's/.*input: \([0-9.]*\).*/\1/')
  if awk "BEGIN{exit !($d < 2)}"; then echo "FAIL $p: no visible change ($d)"; fail=1; else echo "ok   $p (avg change $d)"; fi
done
exit $fail
