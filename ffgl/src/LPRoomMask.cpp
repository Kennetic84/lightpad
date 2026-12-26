// LP Room Mask – an effect that shows a clip only in some parts of the room. Put it on any clip, or on a whole layer.
//  • Mask: from the middle out, from the sides, left to right, floor, ceiling, every other module, random modules, squares,
//    diamonds, a wide frame, slanted bars or clouds, all made for the wall of 4 + 5 + 4 modules
//  • Size: how much is open, from nothing to everything. In "Middle out" half way is exactly the back wall
//  • Move: stands still in the middle of the knob, runs one way below it and the other way above it
//  • Sound opens: the music opens the mask and silence closes it. Open on hit and Step on hit: the beat or the kick does
//  • Whole modules: a module is never cut in two. Amount: how much of the clip the mask hides
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_AMOUNT, P_MASK, P_SIZE, P_SOFT, P_MOVE, P_SOUND, P_HIT, P_STEP, P_WHOLE, P_INVERT, P_TRIG, P_RATE, P_KSENS, P_COUNT, P_FFT = P_COUNT };

class LPRoomMask : public CFFGLPlugin
{
public:
	LPRoomMask()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_AMOUNT, "Amount", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_MASK, "Mask", 12, p[ P_MASK ] );
		const char* ms[] = { "Middle out", "From the sides", "Left to right", "Floor up", "Ceiling down", "Every other module", "Random modules", "Random squares", "Diamonds", "Wide frame", "Slanted bars", "Clouds" };
		for( int i = 0; i < 12; ++i ) SetParamElementInfo( P_MASK, i, ms[ i ], (float)i );
		SetParamInfof( P_SIZE, "Size", FF_TYPE_STANDARD );
		SetParamInfof( P_SOFT, "Softness", FF_TYPE_STANDARD );
		SetParamInfof( P_MOVE, "Move", FF_TYPE_STANDARD );
		SetParamInfof( P_SOUND, "Sound opens", FF_TYPE_STANDARD );
		SetParamInfof( P_HIT, "Open on hit", FF_TYPE_STANDARD );
		SetParamInfof( P_STEP, "Step on hit", FF_TYPE_STANDARD );
		SetParamInfof( P_WHOLE, "Whole modules", FF_TYPE_BOOLEAN );
		SetParamInfof( P_INVERT, "Invert", FF_TYPE_BOOLEAN );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" }; const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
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
		if( (long long)t.hit != lastHit ){ if( lastHit >= 0 ){ kick = 1.f; want += p[ P_STEP ]; } lastHit = (long long)t.hit; }
		kick *= std::exp( -dt / .35f );
		bands.Update( fft, 6, dt, .05f, .45f );
		const float level = std::min( 1.f, bands.loud * ( .25f + .75f * std::max( bands.v[ 0 ], bands.v[ 1 ] ) ) );
		const float mv = p[ P_MOVE ] * 2.f - 1.f; want += std::fabs( mv ) < .02f ? 0.0 : dt * mv * std::fabs( mv ) * 1.6;
		if( want > 4096.0 ){ want -= 4096.0; pos -= 4096.0; } if( want < -4096.0 ){ want += 4096.0; pos += 4096.0; }     // whole rounds, so nothing jumps
		pos += ( want - pos ) * ( 1.0 - std::exp( -dt / .12 ) );                                                        // a step glides into place
		float open = p[ P_SIZE ] * ( 1.f - p[ P_SOUND ] * ( 1.f - level ) ); open += ( 1.f - open ) * kick * p[ P_HIT ];
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; FFGLTexCoords m = GetMaxGLTexCoords( in );
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", m.s, m.t ); sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Mask", (int)( p[ P_MASK ] + .5f ) ); sh.Set( "Open", open ); sh.Set( "Soft", .004f + p[ P_SOFT ] * p[ P_SOFT ] * .6f ); sh.Set( "T", (float)pos );
		sh.Set( "Whole", p[ P_WHOLE ] ); sh.Set( "Invert", p[ P_INVERT ] ); sh.Set( "Amount", p[ P_AMOUNT ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 1.f, 0.f, .5f, .35f, .5f, 0.f, 0.f, 0.f, 0.f, 0.f, 2.f, 1.f, .5f };
	float kick = 0; long long lastHit = -1; double want = 0, pos = 0;
	std::vector< float > fft; lp::Trigger trig; lp::Bands bands; FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPRoomMask::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Res; uniform int Mask; uniform float Open, Soft, T, Whole, Invert, Amount;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_WALL + R"(
float there(float f){ return 1. - abs(mod(f - T, 2.) - 1.); }                       // 0..1 and back again; the same as f while nothing has moved
float dice(vec2 c){ vec3 a = fract(vec3(c.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float roll(vec2 c){ float k = floor(T), f = smoothstep(0., 1., fract(T)); return mix(dice(c + mod(k, 512.) * 7.), dice(c + mod(k + 1., 512.) * 7.), f); }
void main(){
  vec4 clip = texture(InputTexture, uv * MaxUV);
  float i = wallNear(uv.x), x = Whole > .5 ? wallX(i) : uv.x, u = abs(x - .5) * 2., v = abs(uv.y - .5) * 2., asp = Res.x / Res.y, f;
  float out1 = u < .275 ? u / .55 : .5 + (u - .275) / 1.45;                         // half way = the back wall
  if(Mask == 0) f = there(out1);
  else if(Mask == 1) f = there(1. - out1);
  else if(Mask == 2) f = there(x);
  else if(Mask == 3) f = there(uv.y);
  else if(Mask == 4) f = there(1. - uv.y);
  else if(Mask == 5) f = .5 - .5 * cos(3.14159265 * (i - T));
  else if(Mask == 6) f = roll(vec2(i, 3.));
  else if(Mask == 7) f = roll(vec2(i, floor(uv.y * 3.) + 11.));
  else if(Mask == 8){ vec2 q = vec2((uv.x - wallX(i)) / .05, (uv.y - .5) * 3.); q.y = fract(q.y + .5) - .5; f = there(abs(q.x) + abs(q.y)); }
  else if(Mask == 9) f = there(max(u, v));
  else if(Mask == 10) f = there(((x - .5) * asp + (uv.y - .5) * .8) * .9);
  else f = clamp(1.5 * (.65 * vnoise(vec2(x * asp * 1.1 + 40. - T * .6, uv.y * 1.3 + 7.)) + .35 * vnoise(vec2(x * asp * 2.7 + 80. - T * .9, uv.y * 3.1 + 31.))) - .25, 0., 1.);
  float m = 1. - smoothstep(-Soft, Soft, f - mix(-Soft - .001, 1. + Soft + .001, Open));
  if(Invert > .5) m = 1. - m;
  fragColor = clip * mix(1., m, Amount);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPRoomMask >, "LPRM", "LP Room Mask", 2, 1, 1, 0, FF_EFFECT,
	"Shows a clip only in some parts of the room: middle, sides, modules, diamonds and more", "Lightpad by Ignition House" );
