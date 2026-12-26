// LP Fire 2 – fire as a small fluid simulation. Hot gas rises, whirls and drags the flames along, instead of a heat map that is only pushed upwards.
// Each frame: whirls are found and kept alive -> gas is moved, lifted by its heat and stirred -> made to flow round itself (pressure)
//             -> heat and smoke ride on the gas (sharp, bicubic) and cool unevenly -> embers fly with the gas -> glow -> picture.
// Everything is measured in picture heights, so it looks the same on a 216 high wall and in 1080p.
//  • What burns: shapes, their outlines or what moves in the clip, and/or a fire along the floor.
//  • Thin outlines draws only the edges of the flames, as glowing lines.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_SOURCE, P_OUTL, P_SENS, P_AMOUNT, P_FLOOR, P_HEIGHT, P_SPEED, P_TURB, P_SWIRL, P_DETAIL, P_WIND, P_COLOUR, P_HUE, P_CORE, P_THIN, P_GLOW, P_SMOKE, P_EMBERS, P_HAZE, P_IMAGE, P_HIT, P_TRIG, P_RATE, P_KSENS, P_BRIGHT, P_COUNT, P_FFT = P_COUNT };
static const int EW = 64, EH = 16, JACOBI = 22;

class LPFire2 : public CFFGLPlugin
{
public:
	LPFire2()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		const char* n[] = { "Shape - Movement", "Only outlines", "Ignite easily", "Fire strength", "Floor fire", "Flame height", "Speed", "Turbulence", "Swirl", "Fine detail", "Wind" };
		for( FFUInt32 i = 0; i <= P_WIND; ++i ) SetParamInfof( i, n[ i ], FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLOUR, "Colour", 5, p[ P_COLOUR ] );
		const char* c[] = { "Natural fire", "Gas (blue)", "Deep red", "White", "Own colour" };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_COLOUR, i, c[ i ], (float)i );
		const char* m[] = { "Own colour (hue)", "White-hot core", "Thin outlines", "Glow", "Smoke", "Embers", "Heat haze", "Image", "On hit" };
		for( FFUInt32 i = P_HUE; i <= P_HIT; ++i ) SetParamInfof( i, m[ i - P_HUE ], FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" }; const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override;
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override;
	FFResult DeInitGL() override;
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

private:
	float p[ P_COUNT ] = { .3f, .35f, .5f, .7f, 0.f, .5f, .4f, .6f, .6f, .6f, .5f, 0.f, 0.f, .3f, 0.f, .4f, 0.f, .25f, .3f, 0.f, .3f, 2.f, 1.f, .5f, .5f };
	lp::Target vel[ 2 ], prs[ 2 ], tmp, heat[ 2 ], prev, emb[ 2 ], blur[ 2 ];
	FFGLShader velSh, curlSh, divSh, prsSh, gradSh, heatSh, prevSh, embSh, embDraw, blurSh, outSh;
	FFGLScreenQuad quad; GLuint vao = 0; int cv = 0, cp = 0, ch = 0, ce = 0;
	float kick = 0, push = 0; long long lastHit = -1; double time = 0;
	std::vector< float > fft; lp::Trigger trig; lp::Clock clock; lp::Beat beat;
};

// where whirls sit: r = how fast it turns here
static const std::string CURL_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D V; uniform vec2 Px;
void main(){ o = vec4((texture(V, uv + vec2(Px.x, 0.)).y - texture(V, uv - vec2(Px.x, 0.)).y - texture(V, uv + vec2(0., Px.y)).x + texture(V, uv - vec2(0., Px.y)).x) * .5 / Px.y, 0., 0., 1.); }
)";
static const std::string VEL_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D V, H, C; uniform vec2 Px; uniform float A, Dt, T, Lift, Turb, Swirl, Wind, Push, Bed;
void main(){
  vec2 v = texture(V, uv).xy, q = uv - v * Dt * vec2(1. / A, 1.);
  v = texture(V, q).xy;
  float h = texture(H, uv).r; vec2 x = uv * vec2(A, 1.);
  v.y += min(h, 1.3) * Lift * (1. + Push) * Dt;                                    // hot gas rises
  // whirls that the grid would smooth away get their energy back
  float c = texture(C, uv).r;
  vec2 g = vec2(abs(texture(C, uv + vec2(Px.x, 0.)).r) - abs(texture(C, uv - vec2(Px.x, 0.)).r), abs(texture(C, uv + vec2(0., Px.y)).r) - abs(texture(C, uv - vec2(0., Px.y)).r));
  g /= length(g) + 1e-3; v += vec2(g.y, -g.x) * clamp(c, -60., 60.) * Swirl * Px.y * Dt;
  // uneven air, strongest in the flames: big slow gusts and small quick ones
  v.y += Bed * smoothstep(.09, 0., uv.y) * smoothstep(.1, .6, h) * Dt;               // draught under the floor fire
  float w = .12 + smoothstep(0., .5, h);
  vec2 n = vec2(vnoise(x * 3.5 + vec2(3., -T * 1.1)) - .5, 0.) * 1.3 + vec2(vnoise(x * 9. + vec2(17., -T * 2.6)) - .5, vnoise(x * 9. + vec2(51., -T * 2.6)) - .5) + vec2(vnoise(x * 24. + vec2(5., -T * 4.)) - .5, vnoise(x * 24. + vec2(77., -T * 4.)) - .5) * 1.1;
  v += n * Turb * w * Dt; v.x += (Wind - v.x * .15) * step(1e-3, abs(Wind)) * Dt;
  v *= exp(-Dt * (.9 + 1.6 * (1. - smoothstep(0., .25, h))));                         // still air brakes
  v.x *= exp(-Dt * 7. * smoothstep(.3, 0., uv.y) * step(.01, Bed));                    // the floor holds on to the air
  if(uv.y < Px.y * 1.5) v.y = max(v.y, 0.);
  if(!(dot(v, v) < 1e6)) v = vec2(0.);                                                // a number gone wrong must never stay
  o = vec4(clamp(v, -6., 6.), 0., 1.);
}
)";
static const std::string DIV_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D V, H; uniform vec2 Px; uniform float Puff;
void main(){
  float l = texture(V, uv - vec2(Px.x, 0.)).x, r = texture(V, uv + vec2(Px.x, 0.)).x, b = uv.y < Px.y ? 0. : texture(V, uv - vec2(0., Px.y)).y, t = texture(V, uv + vec2(0., Px.y)).y;
  o = vec4((r - l + t - b) * .5 * Px.y - Puff * smoothstep(.55, 1.2, texture(H, uv).r) * Px.y * Px.y, 0., 0., 1.);   // burning gas takes up more room
}
)";
static const std::string PRS_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D P, D; uniform vec2 Px; uniform float K;
void main(){
  float t = uv.y > 1. - Px.y ? 0. : texture(P, uv + vec2(0., Px.y)).r;                // open at the top
  float r = (texture(P, uv - vec2(Px.x, 0.)).r + texture(P, uv + vec2(Px.x, 0.)).r + texture(P, uv - vec2(0., Px.y)).r + t) * K * .25 - texture(D, uv).r * .25;
  o = vec4(abs(r) < 1e3 ? r : 0., 0., 0., 1.);
}
)";
static const std::string GRAD_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D V, P; uniform vec2 Px;
void main(){
  vec2 g = vec2(texture(P, uv + vec2(Px.x, 0.)).r - texture(P, uv - vec2(Px.x, 0.)).r, texture(P, uv + vec2(0., Px.y)).r - texture(P, uv - vec2(0., Px.y)).r) * .5 / Px.y;
  o = vec4(texture(V, uv).xy - g, 0., 1.);
}
)";
static const std::string HEAT_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D InputTexture, H, V, Prev; uniform vec2 MaxUV, Px;
uniform float A, Dt, T, Source, Outl, Sens, Amount, Floor, Cool, Detail, Smoke, Kick, Rise;
vec3 inp(vec2 q){ vec4 c = texture(InputTexture, clamp(q, 0., 1.) * MaxUV); return c.rgb; }
// sharp lookup (Catmull-Rom), kept inside its neighbours so nothing rings
vec4 sharp(vec2 q){
  vec2 s = q / Px, c = floor(s - .5) + .5, f = s - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2, m = (c + w2 / w) * Px, a = (c - 1.) * Px, b = (c + 2.) * Px;
  vec4 r = texture(H, a) * w0.x * w0.y + texture(H, vec2(b.x, a.y)) * w3.x * w0.y + texture(H, vec2(a.x, b.y)) * w0.x * w3.y + texture(H, b) * w3.x * w3.y + texture(H, vec2(m.x, a.y)) * w.x * w0.y + texture(H, vec2(a.x, m.y)) * w0.x * w.y + texture(H, m) * w.x * w.y + texture(H, vec2(b.x, m.y)) * w3.x * w.y + texture(H, vec2(m.x, b.y)) * w.x * w3.y;
  vec4 p0 = texture(H, c * Px), p1 = texture(H, (c + vec2(1., 0.)) * Px), p2 = texture(H, (c + vec2(0., 1.)) * Px), p3 = texture(H, (c + 1.) * Px);
  r = mix(r, texture(H, q), .22);                                                    // a little softness, or the sharpening starts drawing patterns of its own
  return clamp(r, min(min(p0, p1), min(p2, p3)), max(max(p0, p1), max(p2, p3)));
}
void main(){
  vec2 v = texture(V, uv).xy, ia = vec2(1. / A, 1.), x = uv * vec2(A, 1.);
  v = texture(V, uv - v * ia * Dt * .5).xy;
  // flames always climb a little by themselves, also where the big whirls press the gas down: no flat beds of fire
  v.y += Rise * smoothstep(.02, .35, texture(H, uv - vec2(0., .012)).r) * (.55 + .9 * vnoise(vec2(x.x * 13., T * 1.3)));
  vec4 s = sharp(uv - v * ia * Dt); float h = s.r, m = s.g;
  // cooling: thin parts and uneven patches go out first, and that tears the flames into tongues
  float n = .5 * vnoise(x * 7. + vec2(0., -T * 1.7)) + .3 * vnoise(x * 17. + vec2(9., -T * 2.3)) + .2 * vnoise(x * 41. + vec2(31., -T * 2.8));
  float k = mix(1., .15 + 3.4 * n * n, .35 + .65 * Detail);
  float was = h; h = max(h - Cool * k * Dt * (.5 + .75 * h), 0.);
  m = m * exp(-Dt * .55) + (was - h) * smoothstep(.5, .05, h) * Smoke * 2.2; m *= smoothstep(0., .1, uv.x) * .02 + .98;
  // what burns
  vec3 c = inp(uv); float L = luma(c), th = 1. - Sens; vec2 e = vec2(.0065 * ia.x, .0065);
  float ed = length(vec2(luma(inp(uv + vec2(e.x, 0.))) - luma(inp(uv - vec2(e.x, 0.))), luma(inp(uv + vec2(0., e.y))) - luma(inp(uv - vec2(0., e.y)))));
  float shape = mix(smoothstep(.08 + th * .7, .2 + th * .8, L), smoothstep(.04 + th * .25, .12 + th * .35, ed), Outl);
  float mot = smoothstep(.02 + th * .15, .08 + th * .3, abs(L - texture(Prev, uv).r));
  float em = mix(shape, mot, Source) * Amount;
  float hearth = vnoise(vec2(x.x * 3.1, T * .3)) * .5 + vnoise(vec2(x.x * 11., T * .9 + 9.)) * .65;
  em = max(em, Floor * smoothstep(.045 + .05 * hearth, .0, uv.y) * smoothstep(.66 - Floor * .42, .95 - Floor * .36, hearth) * 1.1);
  float cat = vnoise(x * 15. + vec2(0., -T * 2.)) * .6 + vnoise(x * 37. + vec2(40., -T * 3.4)) * .4;       // it does not catch everywhere at once
  em *= (.35 + .95 * smoothstep(.25, .75, cat)) * (1. + Kick * .5) * 1.6;
  h += max(em - h, 0.) * (1. - exp(-Dt * 14.));
  if(!(h >= 0. && h < 1e3)) h = 0.; if(!(m >= 0. && m < 1e3)) m = 0.;
  o = vec4(min(h, 1.5), min(m, 1.5), 0., 1.);
}
)";
static const std::string PREV_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D InputTexture; uniform vec2 MaxUV; uniform float K;
void main(){ o = vec4(luma(texture(InputTexture, uv * MaxUV).rgb), 0., 0., K); }
)";
// embers: xy = place (0..1), z = life left, w = own number
static const std::string EMB_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D E, H, V; uniform float A, Dt, T, Fr;
void main(){
  vec4 e = texelFetch(E, ivec2(gl_FragCoord.xy), 0); float id = gl_FragCoord.x + gl_FragCoord.y * 64.;
  if(e.z <= 0.){
    vec2 q = vec2(h11(id * 1.37 + Fr * .731), h11(id * 2.11 + Fr * 1.193)); float h = texture(H, q).r;
    if(h > .22 && h < 1.1 && h11(id * 3.7 + Fr * .37) < Dt * 9.) e = vec4(q, .5 + h11(id + Fr), h11(id * 7.1 + Fr)); else e.z = 0.;
  } else {
    vec2 v = texture(V, e.xy).xy; float a = T * (1.5 + e.w * 2.) + e.w * 60.;
    e.xy += (v * .9 + vec2(sin(a) + sin(a * 2.3 + 1.), .55 + .3 * sin(a * 1.7)) * .16) * Dt * vec2(1. / A, 1.);
    e.z -= Dt * (.45 + .5 * e.w); if(e.x < 0. || e.x > 1. || e.y > 1.02) e.z = 0.;
  }
  o = e;
}
)";
static const std::string EMBD_VS = std::string( R"(#version 410 core
uniform sampler2D E, V; uniform float A, Size, T; out vec2 q; out float l;
void main(){
  vec4 e = texelFetch(E, ivec2(gl_InstanceID % 64, gl_InstanceID / 64), 0); vec2 c = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  vec2 v = textureLod(V, e.xy, 0.).xy + vec2(0., .1); float s = length(v); vec2 d = v / max(s, 1e-3);
  float r = Size * (.55 + .8 * e.w); vec2 p = d * c.y * r * (1. + min(s * 1.6, 3.5)) + vec2(d.y, -d.x) * c.x * r;
  q = c; l = smoothstep(0., .35, e.z) * (.55 + .45 * sin(T * (7. + 9. * e.w) + e.w * 90.));
  gl_Position = e.z > 0. ? vec4((e.xy + p * vec2(1. / A, 1.)) * 2. - 1., 0., 1.) : vec4(2., 2., 2., 1.);
}
)" );
static const std::string EMBD_FS = std::string( R"(#version 410 core
in vec2 q; in float l; out vec4 o;
)" ) + lp::GLSL_HUE + lp::GLSL_FIRE + R"(
uniform float K; void main(){ float d = max(1. - dot(q, q), 0.); o = vec4(fire(.55 + .6 * d) * d * l * K, 0.); }
)";
static const std::string BLUR_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + R"(
uniform sampler2D S; uniform vec2 D; uniform float First;
void main(){ float s = 0., n = 0.; for(int i = -8; i <= 8; i++){ float w = exp(-float(i * i) / 22.), v = texture(S, uv + D * float(i)).r; s += (First > .5 ? min(v * v, 1.2) : v) * w; n += w; } o = vec4(s / n, 0., 0., 1.); }
)";
static const std::string OUT_FS = std::string( R"(#version 410 core
in vec2 uv; out vec4 o;
)" ) + lp::GLSL_COMMON + lp::GLSL_HUE + lp::GLSL_FIRE + R"(
uniform sampler2D InputTexture, H, B; uniform vec2 MaxUV, Px, Res; uniform float A, T, Thin, Glow, Smoke, Haze, Image, Bright;
void main(){
  vec4 s = texture(H, uv); float h = s.r, b = texture(B, uv).r; vec2 x = uv * vec2(A, 1.);
  float hot = smoothstep(0., .5, b);
  vec2 wob = (vec2(vnoise(x * 22. + vec2(0., -T * 5.)), vnoise(x * 22. + vec2(60., -T * 5.))) - .5) * hot * Haze * .035;   // hot air bends the picture behind it
  vec4 c = texture(InputTexture, clamp(uv + wob * vec2(1. / A, 1.), 0., 1.) * MaxUV);
  vec3 body = fire(h * 1.22);
  if(Thin > 0.){
    // the flames' own contour lines: the outer edge and one inside, equally thin everywhere
    vec2 g = vec2(texture(H, uv + vec2(Px.x, 0.)).r - texture(H, uv - vec2(Px.x, 0.)).r, texture(H, uv + vec2(0., Px.y)).r - texture(H, uv - vec2(0., Px.y)).r) * .5 / Px.y;
    float gl = max(length(g), .6), w = .0055, l1 = exp(-pow((h - .16) / gl / w, 2.)), l2 = exp(-pow((h - .5) / gl / w, 2.));
    body = mix(body, fire(.95) * l1 + fire(1.25) * l2 * .8 + body * .05, Thin);
  }
  vec3 halo = fire(sqrt(b) * .8) * b * Glow * (1. - .65 * Thin);
  float sm = s.g * (.6 + .6 * vnoise(x * 9. + vec2(0., -T))) * Smoke;
  vec3 smoke = (vec3(.055) + fire(sqrt(b) * .75) * .35) * sm;
  vec3 img = min(c.rgb * Image, vec3(1.)) * exp(-sm * 1.2);
  vec3 f = min((body + halo + smoke) * Bright, vec3(1.)), r = 1. - (1. - img) * (1. - f);
  o = vec4(r, max(c.a * Image, max(r.r, max(r.g, r.b))));
}
)";

FFResult LPFire2::InitGL( const FFGLViewportStruct* vp )
{
	bool ok = quad.Initialise() && embDraw.Compile( EMBD_VS.c_str(), EMBD_FS.c_str() );
	const std::pair< FFGLShader*, const std::string* > L[] = { { &velSh, &VEL_FS }, { &curlSh, &CURL_FS }, { &divSh, &DIV_FS }, { &prsSh, &PRS_FS }, { &gradSh, &GRAD_FS }, { &heatSh, &HEAT_FS }, { &prevSh, &PREV_FS }, { &embSh, &EMB_FS }, { &blurSh, &BLUR_FS }, { &outSh, &OUT_FS } };
	for( const auto& s : L ) ok = ok && s.first->Compile( lp::VS, s.second->c_str() );
	if( !ok ){ DeInitGL(); return FF_FAIL; }
	glGenVertexArrays( 1, &vao );
	return CFFGLPlugin::InitGL( vp );
}
FFResult LPFire2::DeInitGL()
{
	for( FFGLShader* s : { &velSh, &curlSh, &divSh, &prsSh, &gradSh, &heatSh, &prevSh, &embSh, &embDraw, &blurSh, &outSh } ) s->FreeGLResources();
	for( lp::Target* t : { &vel[ 0 ], &vel[ 1 ], &prs[ 0 ], &prs[ 1 ], &tmp, &heat[ 0 ], &heat[ 1 ], &prev, &emb[ 0 ], &emb[ 1 ], &blur[ 0 ], &blur[ 1 ] } ) t->Release();
	quad.Release(); if( vao ){ glDeleteVertexArrays( 1, &vao ); vao = 0; }
	return FF_SUCCESS;
}

FFResult LPFire2::ProcessOpenGL( ProcessOpenGLStruct* pGL )
{
	if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
	const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; const FFGLTexCoords uvm = GetMaxGLTexCoords( in );
	const float real = std::min( clock.Tick(), 1.f / 25.f ); float bp; const double beats = beat.Update( bpm, barPhase, real, bp );
	{ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f, beats, bp, fft, real, p[ P_KSENS ] );
	if( (long long)t.hit != lastHit ){ if( lastHit >= 0 ) kick = 1.f; lastHit = (long long)t.hit; }
	kick *= std::exp( -real / .28f ); push += ( kick - push ) * ( 1.f - std::exp( -real / .05f ) );      // swells, never snaps
	const float dt = real * ( .15f + p[ P_SPEED ] * p[ P_SPEED ] * 3.2f + p[ P_SPEED ] * .5f ); time = std::fmod( time + dt, 2048.0 );
	const float T = (float)time, hit = push * p[ P_HIT ], W = (float)currentViewport.width, Hh = (float)currentViewport.height, A = W / Hh;
	// the gas on a coarse grid, the flames on a fine one
	const GLsizei vh = std::min( 180, std::max( 72, (int)( Hh * .5f ) ) ), vw = std::max( 8, (int)( vh * A ) ), hh = std::min( 720, std::max( 72, (int)Hh ) ), hw = std::max( 8, (int)( hh * A ) ), bh = std::max( 27, hh / 6 ), bw = std::max( 8, (int)( bh * A ) );
	bool fresh = false;
	for( int i = 0; i < 2; ++i )
	{
		if( vel[ i ].Ensure( vw, vh, GL_RGBA16F ) ){ vel[ i ].Clear(); fresh = true; } if( prs[ i ].Ensure( vw, vh, GL_RGBA16F ) ) prs[ i ].Clear();
		if( heat[ i ].Ensure( hw, hh, GL_RGBA16F ) ) heat[ i ].Clear(); if( emb[ i ].Ensure( EW, EH, GL_RGBA32F ) ) emb[ i ].Clear(); if( blur[ i ].Ensure( bw, bh, GL_RGBA16F ) ) blur[ i ].Clear();
	}
	if( tmp.Ensure( vw, vh, GL_RGBA16F ) ) tmp.Clear(); if( prev.Ensure( hw, hh, GL_RGBA16F ) ){ prev.Clear(); fresh = true; }
	const float px = 1.f / vw, py = 1.f / vh;
	typedef std::initializer_list< std::pair< const char*, GLuint > > Texs;
	const auto pass = [&]( FFGLShader& sh, lp::Target& to, Texs tx, const auto& set )
	{
		ScopedFBOBinding fb( to.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT ); glViewport( 0, 0, to.fbo.GetWidth(), to.fbo.GetHeight() );
		ScopedShaderBinding sb( sh.GetGLID() ); lp::TexUnits tu; int u = 0;
		for( const auto& x : tx ){ tu.Bind( u, x.second ); sh.Set( x.first, u++ ); }
		set( sh ); quad.Draw();
	};
	const auto cell = [&]( FFGLShader& s ){ s.Set( "Px", px, py ); };
	const auto look = [&]( FFGLShader& s ){ s.Set( "Mode", p[ P_COLOUR ] ); s.Set( "Hue", p[ P_HUE ] ); s.Set( "Core", p[ P_CORE ] ); };
	if( fresh ) pass( prevSh, prev, { { "InputTexture", in.Handle } }, [&]( FFGLShader& s ){ s.Set( "MaxUV", uvm.s, uvm.t ); s.Set( "K", 1.f ); } );   // no flash of "everything moved" at the start

	pass( curlSh, tmp, { { "V", vel[ cv ].Tex() } }, cell );
	pass( velSh, vel[ 1 - cv ], { { "V", vel[ cv ].Tex() }, { "H", heat[ ch ].Tex() }, { "C", tmp.Tex() } }, [&]( FFGLShader& s )
	{ cell( s ); s.Set( "A", A ); s.Set( "Dt", dt ); s.Set( "T", T ); s.Set( "Lift", 4.f + p[ P_HEIGHT ] * 9.f ); s.Set( "Push", hit * 1.4f ); s.Set( "Bed", p[ P_FLOOR ] * 16.f ); s.Set( "Turb", p[ P_TURB ] * p[ P_TURB ] * 34.f ); s.Set( "Swirl", p[ P_SWIRL ] * 9.f ); s.Set( "Wind", ( p[ P_WIND ] - .5f ) * 3.f ); } );
	cv = 1 - cv;
	pass( divSh, tmp, { { "V", vel[ cv ].Tex() }, { "H", heat[ ch ].Tex() } }, [&]( FFGLShader& s ){ cell( s ); s.Set( "Puff", 1.6f + hit * 5.f ); } );
	// K a little under 1: the pressure only reaches about a tenth of the height, so every column gets flames of its own instead of all air being drawn to one big fire
	for( int i = 0; i < JACOBI; ++i ){ pass( prsSh, prs[ 1 - cp ], { { "P", prs[ cp ].Tex() }, { "D", tmp.Tex() } }, [&]( FFGLShader& s ){ cell( s ); s.Set( "K", .995f ); } ); cp = 1 - cp; }
	pass( gradSh, vel[ 1 - cv ], { { "V", vel[ cv ].Tex() }, { "P", prs[ cp ].Tex() } }, cell ); cv = 1 - cv;

	pass( heatSh, heat[ 1 - ch ], { { "InputTexture", in.Handle }, { "H", heat[ ch ].Tex() }, { "V", vel[ cv ].Tex() }, { "Prev", prev.Tex() } }, [&]( FFGLShader& s )
	{
		s.Set( "MaxUV", uvm.s, uvm.t ); s.Set( "Px", 1.f / hw, 1.f / hh ); s.Set( "A", A ); s.Set( "Dt", dt ); s.Set( "T", T ); s.Set( "Kick", hit ); s.Set( "Rise", .15f + p[ P_HEIGHT ] * 1.1f );
		s.Set( "Source", p[ P_SOURCE ] ); s.Set( "Outl", p[ P_OUTL ] ); s.Set( "Sens", p[ P_SENS ] ); s.Set( "Amount", p[ P_AMOUNT ] ); s.Set( "Floor", p[ P_FLOOR ] );
		s.Set( "Cool", 1.f / ( .1f + std::pow( p[ P_HEIGHT ], 1.4f ) * .85f ) ); s.Set( "Detail", p[ P_DETAIL ] ); s.Set( "Smoke", p[ P_SMOKE ] );
	} );
	ch = 1 - ch;
	// remembers the picture softly (about a tenth of a second), so slow movement also shows
	{
		glEnable( GL_BLEND ); glBlendFunc( GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA );
		pass( prevSh, prev, { { "InputTexture", in.Handle } }, [&]( FFGLShader& s ){ s.Set( "MaxUV", uvm.s, uvm.t ); s.Set( "K", 1.f - std::exp( -real / .1f ) ); } );
		glDisable( GL_BLEND ); glBlendFunc( GL_ONE, GL_ZERO );
	}
	pass( embSh, emb[ 1 - ce ], { { "E", emb[ ce ].Tex() }, { "H", heat[ ch ].Tex() }, { "V", vel[ cv ].Tex() } }, [&]( FFGLShader& s ){ s.Set( "A", A ); s.Set( "Dt", dt ); s.Set( "T", T ); s.Set( "Fr", (float)std::fmod( time * 60.0, 997.0 ) ); } );
	ce = 1 - ce;
	pass( blurSh, blur[ 0 ], { { "S", heat[ ch ].Tex() } }, [&]( FFGLShader& s ){ s.Set( "D", .016f / A, 0.f ); s.Set( "First", 1.f ); } );
	pass( blurSh, blur[ 1 ], { { "S", blur[ 0 ].Tex() } }, [&]( FFGLShader& s ){ s.Set( "D", 0.f, .016f ); s.Set( "First", 0.f ); } );

	glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
	const float bright = p[ P_BRIGHT ] * 2.f;
	{
		ScopedShaderBinding sb( outSh.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, heat[ ch ].Tex() ); tu.Bind( 2, blur[ 1 ].Tex() ); look( outSh );
		outSh.Set( "InputTexture", 0 ); outSh.Set( "H", 1 ); outSh.Set( "B", 2 ); outSh.Set( "MaxUV", uvm.s, uvm.t ); outSh.Set( "Px", 1.f / hw, 1.f / hh ); outSh.Set( "A", A ); outSh.Set( "T", T );
		outSh.Set( "Thin", p[ P_THIN ] ); outSh.Set( "Glow", p[ P_GLOW ] ); outSh.Set( "Smoke", p[ P_SMOKE ] ); outSh.Set( "Haze", p[ P_HAZE ] ); outSh.Set( "Image", p[ P_IMAGE ] ); outSh.Set( "Bright", bright );
		quad.Draw();
	}
	const int n = (int)( p[ P_EMBERS ] * p[ P_EMBERS ] * EW * EH );
	if( n > 0 )
	{
		ScopedShaderBinding sb( embDraw.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, emb[ ce ].Tex() ); tu.Bind( 1, vel[ cv ].Tex() ); look( embDraw );
		embDraw.Set( "E", 0 ); embDraw.Set( "V", 1 ); embDraw.Set( "A", A ); embDraw.Set( "T", T ); embDraw.Set( "Size", .0075f ); embDraw.Set( "K", bright );
		glEnable( GL_BLEND ); glBlendFunc( GL_ONE, GL_ONE ); glBindVertexArray( vao ); glDrawArraysInstanced( GL_TRIANGLE_STRIP, 0, 4, n ); glBindVertexArray( 0 ); glDisable( GL_BLEND ); glBlendFunc( GL_ONE, GL_ZERO );
	}
	return FF_SUCCESS;
}

static CFFGLPluginInfo PluginInfo( PluginFactory< LPFire2 >, "LPF2", "LP Fire 2", 2, 1, 1, 0, FF_EFFECT,
	"Fire that flows: flames, whirls, embers and smoke from whatever shines or moves in the clip", "Lightpad by Ignition House" );
