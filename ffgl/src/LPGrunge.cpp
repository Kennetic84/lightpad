// LP Grunge – wears a picture that is too clean: like an old photocopy or a print on a rough wall.
//  • Grain: coarse grains in the light  • Worn: patches where the paint has come off  • Scratches: thin marks across the picture
//  • Rough edges: lines become uneven and frayed  • Smear: the light bleeds sideways, like a bad copy
//  • Shake: the picture sits a little loose  • Contrast and Bleach: harder and with less colour
//  • Black stays black, so it only touches what is lit. Movement: how lively the wear is; at 0 it stands still
//  • On hit: the wear grows a moment on the beat or the kick
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_AMOUNT, P_GRAIN, P_GSIZE, P_WORN, P_WSIZE, P_SCRATCH, P_ROUGH, P_SMEAR, P_SHAKE, P_CONTRAST, P_BLEACH, P_MOVE, P_HIT, P_TRIG, P_RATE, P_KSENS, P_BRIGHT, P_COUNT, P_FFT = P_COUNT };

class LPGrunge : public CFFGLPlugin
{
public:
	LPGrunge()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		const char* n[] = { "Amount", "Grain", "Grain size", "Worn", "Worn size", "Scratches", "Rough edges", "Smear", "Shake", "Contrast", "Bleach", "Movement", "On hit" };
		for( FFUInt32 i = 0; i <= P_HIT; ++i ) SetParamInfof( i, n[ i ], FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" }; const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const float dt = clock.Tick(); float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		{ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
		const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f, beats, b, fft, dt, p[ P_KSENS ] );
		if( (long long)t.hit != lastHit ){ if( lastHit >= 0 ) kick = 1.f; lastHit = (long long)t.hit; }
		kick *= std::exp( -dt / .25f ); time = std::fmod( time + dt * p[ P_MOVE ] * p[ P_MOVE ] * 24.0, 4096.0 );
		const float a = std::min( 1.5f, p[ P_AMOUNT ] * ( 1.f + kick * p[ P_HIT ] * 1.2f ) );
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; FFGLTexCoords m = GetMaxGLTexCoords( in );
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", m.s, m.t ); sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height ); sh.Set( "T", (float)time );
		sh.Set( "A", a ); sh.Set( "Grain", p[ P_GRAIN ] ); sh.Set( "GSize", 1.f + p[ P_GSIZE ] * 5.f ); sh.Set( "Worn", p[ P_WORN ] ); sh.Set( "WSize", 14.f + p[ P_WSIZE ] * p[ P_WSIZE ] * 220.f );
		sh.Set( "Scratch", p[ P_SCRATCH ] ); sh.Set( "Rough", p[ P_ROUGH ] ); sh.Set( "Smear", p[ P_SMEAR ] ); sh.Set( "Shake", p[ P_SHAKE ] ); sh.Set( "Contrast", p[ P_CONTRAST ] ); sh.Set( "Bleach", p[ P_BLEACH ] ); sh.Set( "Bright", p[ P_BRIGHT ] * 2.f );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .7f, .5f, .15f, .32f, .4f, .4f, .4f, .25f, .15f, .3f, .2f, .5f, .3f, 2.f, 1.f, .5f, .5f };
	float kick = 0; long long lastHit = -1; double time = 0;
	std::vector< float > fft; lp::Trigger trig; FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPGrunge::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Res;
uniform float T, A, Grain, GSize, Worn, WSize, Scratch, Rough, Smear, Shake, Contrast, Bleach, Bright;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
float grit(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float rust(vec2 p){ return .5 * vnoise(p) + .27 * vnoise(p * 2.1 + 7.) + .15 * vnoise(p * 4.3 + 19.) + .08 * vnoise(p * 8.7 + 31.); }
vec4 pic(vec2 p){ return texture(InputTexture, clamp(p / Res, 0., 1.) * MaxUV); }
// scratches: long thin slanted marks, each there for a while; s picks another set
float scratches(vec2 q, float s){
  float c = floor(q.x / 46.), v = 0.;
  for(int i = -1; i <= 1; i++){
    float k = c + float(i), h = vnoise(vec2(k * 17.31 + .5, s * 3.7 + .5)), g = vnoise(vec2(k * 5.77 + .5, s * 9.1 + 40.5));
    float x = (k + g) * 46. + (q.y - 108.) * (h - .5) * .5 + 3. * (vnoise(vec2(q.y * .03, k * 3.)) - .5);
    v = max(v, smoothstep(1.1, .2, abs(q.x - x)) * step(.5, h) * smoothstep(.35, .6, vnoise(vec2(q.y * .035 + g * 90., k))));
  }
  return v;
}
void main(){
  vec2 q = uv * Res, w = q * 216. / Res.y;                           // w = pixels on a 216 high wall
  float px = Res.y / 216., f = floor(T), k = smoothstep(0., 1., fract(T)), slow = T * .05;
  vec2 j = mix(vec2(vnoise(vec2(f * 7.3 + .5, 3.5)), vnoise(vec2(f * 5.1 + .5, 9.5))), vec2(vnoise(vec2(f * 7.3 + 7.8, 3.5)), vnoise(vec2(f * 5.1 + 5.6, 9.5))), k) - .5;
  q += j * Shake * A * 7. * px;
  vec2 r = vec2(rust(w * .21 + 3.), rust(w * .21 + 57.)) - .5, r2 = vec2(vnoise(w * .75 + slow), vnoise(w * .75 + 91. - slow)) - .5;
  q += (r * 9. + r2 * 4.) * Rough * A * px;
  vec4 c = pic(q); vec3 s = vec3(0.);
  if(Smear > 0.){ float n = 0.; for(int i = 1; i <= 10; i++){ float x = float(i), g = exp(-x * .25); s += pic(q - vec2(x * 3.2 * px, 0.)).rgb * g; n += g; } s /= n; c.rgb = max(c.rgb, s * (.4 + 1.2 * vnoise(vec2(w.x * .02, w.y * .9))) * Smear * A * 1.3); }
  vec2 g = floor(w / GSize);
  float g0 = grit(g + f * 13.7), g1 = grit(g + (f + 1.) * 13.7), gr = mix(g0, g1, k);
  float wear = rust(w / WSize + vec2(slow * .3, 0.)) + .22 * (vnoise(w * .33) - .5);
  float hole = (1. - smoothstep(.02, .3, wear - (.18 + .42 * Worn))) * step(.001, Worn);
  float m = 1.;
  m *= 1. - clamp(hole * Worn * 1.5 * A, 0., .94);
  m *= mix(1., gr * 1.5, clamp(Grain * A, 0., 1.));
  m *= 1. - clamp(max(scratches(w, floor(T * .09)) * (1. - smoothstep(.8, 1., fract(T * .09))) * smoothstep(0., .2, fract(T * .09)), scratches(w.yx * vec2(1., .15) + 300., 5.) * .7) * Scratch * A * 1.2, 0., .95);
  vec3 o = c.rgb * m; float l = dot(o, vec3(.299, .587, .114));
  o = mix(o, vec3(l), clamp(Bleach * A, 0., 1.));
  o = mix(o, smoothstep(.03, .6, o), clamp(Contrast * A, 0., 1.));
  fragColor = vec4(o * Bright * (1. + .5 * clamp(A, 0., 1.)), c.a);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPGrunge >, "LPGR", "LP Grunge", 2, 1, 1, 0, FF_EFFECT,
	"Wears a clean picture: grain, scratches, worn patches and rough edges", "Lightpad by Ignition House" );
