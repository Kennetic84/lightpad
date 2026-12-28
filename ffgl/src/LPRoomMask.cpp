// LP Room Mask – an effect that shows a clip only in some parts of the room. Put it on any clip, or on a whole layer.
//  • Mask: from the middle out, from the sides, left to right, floor, ceiling, every other module, random modules, squares,
//    diamonds, a wide frame, slanted bars or clouds, all made for the wall of 4 + 5 + 4 modules
//  • Size: how much is open, from nothing to everything. In "Middle out" half way is exactly the back wall
//  • Move: stands still in the middle of the knob, runs one way below it and the other way above it
//  • Sound opens: the music opens the mask and silence closes it. Open on hit and Step on hit: the beat or the kick does
//  • Phase (saved as "Out of step"): 0 = the whole room moves as one. Higher up every module gets its own place in the movement, and its own
//    quarter of a beat for the hits, so they run apart but stay in time. Turned down again they are all together at once
//  • Exact number (Random modules and Random squares): Size is an exact number of modules or squares, and there are always
//    that many open, also while they change places. With Phase up they change at different times, so the number wanders a little
//  • Whole modules: a module is never cut in two. Amount: how much of the clip the mask hides
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_AMOUNT, P_MASK, P_SIZE, P_SOFT, P_MOVE, P_SOUND, P_HIT, P_STEP, P_WHOLE, P_INVERT, P_TRIG, P_RATE, P_KSENS, P_OUT, P_EXACT, P_COUNT, P_FFT = P_COUNT };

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
		SetParamInfof( P_OUT, "Out of step", FF_TYPE_STANDARD ); SetParamDisplayName( P_OUT, "Phase", true );   // shown name only: saved clips find it as "Out of step"
		SetParamInfof( P_EXACT, "Exact number", FF_TYPE_BOOLEAN );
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
		if( (long long)t.hit != lastHit )
		{
			for( int i = 0; i < N; ++i ){ if( due[ i ] ) hit( i ); due[ i ] = lastHit >= 0; }                             // nobody loses a hit
			lastHit = (long long)t.hit;
		}
		const float q = std::min( 60.f / b, t.per ) / 4.f, out = p[ P_OUT ];                                            // quarters of a beat, or of a short hit
		for( int i = 0; i < N; ++i )
		{
			const float wait = std::min( std::floor( ( i * 7 % N ) / (float)N * out * std::min( t.per, 60.f / b ) / q + .5f ) * q, t.per - q );
			if( due[ i ] && t.since >= wait - .002f ){ hit( i ); due[ i ] = false; }
			kick[ i ] *= std::exp( -dt / .35f );
		}
		bands.Update( fft, 6, dt, .05f, .45f );
		const float level = std::min( 1.f, bands.loud * ( .25f + .75f * std::max( bands.v[ 0 ], bands.v[ 1 ] ) ) );
		const float mv = p[ P_MOVE ] * 2.f - 1.f; const double run = std::fabs( mv ) < .02f ? 0.0 : dt * mv * std::fabs( mv ) * 1.6;
		const int mask = (int)( p[ P_MASK ] + .5f ), pieces = p[ P_EXACT ] < .5f ? 0 : mask == 6 ? N : mask == 7 ? N * 3 : 0;
		float open = ( pieces ? std::round( p[ P_SIZE ] * pieces ) / pieces : p[ P_SIZE ] ) * ( 1.f - p[ P_SOUND ] * ( 1.f - level ) ), T[ N ], O[ N ];
		for( int i = 0; i < N; ++i )
		{
			double &w = want[ i ], &x = pos[ i ]; w += run;
			if( w > 4096.0 ){ w -= 4096.0; x -= 4096.0; } if( w < -4096.0 ){ w += 4096.0; x += 4096.0; }                // whole rounds, so nothing jumps
			x += ( w - x ) * ( 1.0 - std::exp( -dt / .12 ) );                                                          // a step glides into place
			T[ i ] = (float)( x + out * 2.0 * ( ( i * 5 % N ) - N / 2 ) / N );                                         // spread evenly over one whole round, neighbours far apart
			O[ i ] = open + ( 1.f - open ) * kick[ i ] * p[ P_HIT ];
		}
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; FFGLTexCoords m = GetMaxGLTexCoords( in );
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", m.s, m.t ); sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Mask", mask ); sh.Set( "Exact", (float)pieces ); sh.Set( "Soft", .004f + p[ P_SOFT ] * p[ P_SOFT ] * .6f ); sh.Set( "Out", out );
		glUniform1fv( sh.FindUniform( "Ts" ), N, T ); glUniform1fv( sh.FindUniform( "Os" ), N, O );
		sh.Set( "Whole", p[ P_WHOLE ] ); sh.Set( "Invert", p[ P_INVERT ] ); sh.Set( "Amount", p[ P_AMOUNT ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	static const int N = 13;                          // modules
	void hit( int i ){ kick[ i ] = 1.f; want[ i ] += p[ P_STEP ]; }
	float p[ P_COUNT ] = { 1.f, 0.f, .5f, .35f, .5f, 0.f, 0.f, 0.f, 0.f, 0.f, 2.f, 1.f, .5f, 0.f };
	float kick[ N ] = {}; bool due[ N ] = {}; long long lastHit = -1; double want[ N ] = {}, pos[ N ] = {};
	std::vector< float > fft; lp::Trigger trig; lp::Bands bands; FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPRoomMask::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Res; uniform int Mask; uniform float Soft, Whole, Invert, Amount, Out, Exact, Ts[13], Os[13];
in vec2 uv; out vec4 fragColor;
float T, Open;                                                                       // this module's own
)" ) + lp::GLSL_COMMON + lp::GLSL_WALL + R"(
float there(float f){ return 1. - abs(mod(f - T, 2.) - 1.); }                       // 0..1 and back again; the same as f while nothing has moved
float dice(vec2 c){ vec3 a = fract(vec3(c.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float roll(vec2 c){ float k = floor(T), f = smoothstep(0., 1., fract(T)); return mix(dice(c + mod(k, 512.) * 7.), dice(c + mod(k + 1., 512.) * 7.), f); }
// Exact number: every piece has a place in a queue, a new queue for every step, and the first ones in it are open
float turn(vec2 me, float k){ float d = dice(me + mod(k, 512.) * 7.), n = 0.; for(int j = 0; j < int(Exact); j++){ vec2 c = Mask == 6 ? vec2(float(j), 3.) : vec2(float(j / 3), float(j % 3) + 11.); if(c != me && dice(c + mod(k, 512.) * 7.) < d) n++; } return clamp(Open * Exact - n, 0., 1.); }
float queue(vec2 me){ float k = floor(T); return mix(turn(me, k), turn(me, k + 1.), smoothstep(0., 1., fract(T))); }
void main(){
  vec4 clip = texture(InputTexture, uv * MaxUV);
  float i = wallNear(uv.x); T = Ts[int(i)]; Open = Os[int(i)];
  float x = Whole > .5 ? wallX(i) : uv.x, u = abs(x - .5) * 2., v = abs(uv.y - .5) * 2., asp = Res.x / Res.y, f;
  float out1 = u < .275 ? u / .55 : .5 + (u - .275) / 1.45;                         // half way = the back wall
  if(Mask == 0) f = there(out1);
  else if(Mask == 1) f = there(1. - out1);
  else if(Mask == 2) f = there(x);
  else if(Mask == 3) f = there(uv.y);
  else if(Mask == 4) f = there(1. - uv.y);
  else if(Mask == 5) f = .5 - .5 * cos(3.14159265 * (i - T));
  else if(Mask == 6) f = roll(vec2(i, 3.));
  else if(Mask == 7){ T += Out * .667 * floor(uv.y * 3.); f = roll(vec2(i, floor(uv.y * 3.) + 11.)); }
  else if(Mask == 8){ vec2 q = vec2((uv.x - wallX(i)) / .05, (uv.y - .5) * 3.); q.y = fract(q.y + .5) - .5; f = there(abs(q.x) + abs(q.y)); }
  else if(Mask == 9) f = there(max(u, v));
  else if(Mask == 10) f = there(((x - .5) * asp + (uv.y - .5) * .8) * .9);
  else f = clamp(1.5 * (.65 * vnoise(vec2(x * asp * 1.1 + 40. - T * .6, uv.y * 1.3 + 7.)) + .35 * vnoise(vec2(x * asp * 2.7 + 80. - T * .9, uv.y * 3.1 + 31.))) - .25, 0., 1.);
  float m = 1. - smoothstep(-Soft, Soft, f - mix(-Soft - .001, 1. + Soft + .001, Open));
  if(Exact > .5) m = queue(Mask == 6 ? vec2(i, 3.) : vec2(i, floor(uv.y * 3.) + 11.));
  if(Invert > .5) m = 1. - m;
  fragColor = clip * mix(1., m, Amount);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPRoomMask >, "LPRM", "LP Room Mask", 2, 1, 1, 0, FF_EFFECT,
	"Shows a clip only in some parts of the room: middle, sides, modules, diamonds and more", "Lightpad by Ignition House" );
