# Pulls the GLSL out of the plugin sources so the browser test page can run exactly the same shaders (GLSL 410 -> ES 300)
import re, json, sys, os
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src') + '/'
common = open(d + 'LPCommon.h').read()
raw = lambda s, n: re.search(r'static const char ' + n + r'\[\] = R"\((.*?)\)";', s, re.S).group(1)
VS, GC = raw(common, 'VS'), raw(common, 'GLSL_COMMON')
blocks = {'GLSL_COMMON': GC, 'GLSL_WALL': raw(common, 'GLSL_WALL'), 'GLSL_HUE': raw(common, 'GLSL_HUE'), 'GLSL_FIRE': raw(common, 'GLSL_FIRE')}
es = lambda src: src.replace('#version 410 core', '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;')
out = {'VS': es(VS)}
for f in sorted(os.listdir(d)):
    if not f.endswith('.cpp'): continue
    s = open(d + f).read(); tag = f[:-4]
    for m in re.finditer(r'(?:static )?const std::string (?:\w+::)?(\w+) = std::string\( R"\((.*?)\)" \)((?: \+ lp::GLSL_\w+)+ \+ R"\((.*?)\)")?;', s, re.S):
        out[tag + '_' + m.group(1)] = es(m.group(2) + (''.join(blocks[b] for b in re.findall(r'lp::(GLSL_\w+)', m.group(3).split('R"')[0])) + m.group(4) if m.group(3) else ''))
open(sys.argv[1], 'w').write('export const SH = ' + json.dumps(out) + ';')
print(sorted(out))
