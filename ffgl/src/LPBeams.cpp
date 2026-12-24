// LP Beams – the clip as light beams cutting through haze, like moving heads in a dark room. Every column of the
// picture is a lamp: it takes its colour (and, if you like, its brightness) from the clip in that column, and the
// lamps swing on Resolume's BPM in patterns. With 20 lamps every module column on a 20-slot wall gets its own beam.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_PATTERN, P_LAMPS, P_SWING, P_SPEED, P_WIDTH, P_HAZE, P_PULSE, P_FOLLOW, P_COLOUR, P_FROM, P_IMAGE, P_TRIG, P_KSENS, P_BPAT, P_BLEN, P_S1, P_SLAST = P_S1 + 15, P_WALL, P_COUNT, P_FFT = P_COUNT };

class LPBeams : public CFFGLPlugin
{
public:
	LPBeams()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetOptionParamInfo( P_PATTERN, "Pattern", 6, p[ P_PATTERN ] );
		const char* pats[] = { "Parallel", "Fan", "Wave", "Cross", "Scatter", "Still" };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_PATTERN, i, pats[ i ], (float)i );
		SetParamInfof( P_LAMPS, "Lamps (1-20)", FF_TYPE_STANDARD );
		SetParamInfof( P_SWING, "Swing", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_SPEED, "Speed", 5, p[ P_SPEED ] );
		const char* sp[] = { "4 bars", "2 bars", "1 bar", "1/2 bar", "1 beat" };
		const float sv[] = { 16.f, 8.f, 4.f, 2.f, 1.f };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_SPEED, i, sp[ i ], sv[ i ] );
		SetParamInfof( P_WIDTH, "Beam width", FF_TYPE_STANDARD );
		SetParamInfof( P_HAZE, "Haze", FF_TYPE_STANDARD );
		SetParamInfof( P_PULSE, "Pulse on beat", FF_TYPE_STANDARD );
		SetParamInfof( P_FOLLOW, "Follow clip brightness", FF_TYPE_STANDARD );
		SetParamInfof( P_COLOUR, "Colour (clip - white)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_FROM, "Lamps at", 2, p[ P_FROM ] );
		SetParamElementInfo( P_FROM, 0, "Top", 0.f ); SetParamElementInfo( P_FROM, 1, "Bottom", 1.f );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Pulse follows", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		LP_PATTERN_PARAMS( P_BPAT, p );
		LP_WALL_PARAM( P_WALL, p );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );          // Resolume fills this with the audio spectrum
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	// the host also sets a default on the audio (FFT) parameter when it creates the effect: accept it, or Resolume drops the instance
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		const float dt = clock.Tick(); float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float per = p[ P_SPEED ] > 0.f ? p[ P_SPEED ] : 4.f;      // beats per swing cycle
		ReadFFT(); const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), 1.f, beats, b, fft, dt, p[ P_KSENS ], (int)( p[ P_BPAT ] + .5f ), (int)( p[ P_BLEN ] + .5f ), lp::PatBits( p + P_S1 ) );   // the pulse: on the beat or on the kick
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
		sh.Set( "Aspect", in.Height ? (float)in.Width / in.Height : 1.f );
		sh.Set( "Cycle", (float)std::fmod( beats / per, 1000.0 ) ); sh.Set( "BeatFrac", std::min( 1.f, t.since / t.per ) );
		sh.Set( "Time", (float)std::fmod( clock.t, 1000.0 ) );
		sh.Set( "Pattern", p[ P_PATTERN ] ); sh.Set( "N", p[ P_WALL ] > .5f ? (float)lp::WALL_N : (float)lp::Columns( p[ P_LAMPS ] ) ); sh.Set( "Wall", p[ P_WALL ] );
		sh.Set( "Swing", p[ P_SWING ] ); sh.Set( "Width", p[ P_WIDTH ] ); sh.Set( "Haze", p[ P_HAZE ] ); sh.Set( "Pulse", p[ P_PULSE ] );
		sh.Set( "Follow", p[ P_FOLLOW ] ); sh.Set( "Colour", p[ P_COLOUR ] ); sh.Set( "FromBottom", p[ P_FROM ] ); sh.Set( "Image", p[ P_IMAGE ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 1.f, 1.f, .5f, 4.f, .35f, .6f, .3f, .5f, .2f, 0.f, 0.f, 0.f, .5f };
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig;

	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPBeams >, "LPBM", "LP Beams", 2, 1, 1, 0, FF_EFFECT,
	"The clip as light beams through haze – one lamp per column, swinging on the BPM", "Lightpad by Ignition House" );

const std::string LPBeams::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
uniform float Aspect, Cycle, BeatFrac, Time, Pattern, N, Swing, Width, Haze, Pulse, Follow, Colour, FromBottom, Image;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_WALL + R"(
float lampX(float i){ return Wall > .5 ? wallX(i) : (i + .5) / N; }
// where lamp i points: an angle from straight down (radians)
float aim(float i){
  float s = sin(Cycle * 6.2832), c = cos(Cycle * 6.2832), x = lampX(i) - .5, amp = Swing * 1.1;
  if(Pattern < .5) return s * amp;                                      // Parallel: all together
  if(Pattern < 1.5) return x * 2. * amp * (.35 + .65 * (.5 + .5 * s));  // Fan: open and close
  if(Pattern < 2.5) return sin(Cycle * 6.2832 + i * .7) * amp;          // Wave: rolls along the wall
  if(Pattern < 3.5) return (mod(i, 2.) < .5 ? s : -s) * amp;            // Cross: every other one the other way
  if(Pattern < 4.5) return sin(Cycle * 6.2832 * (.7 + h11(i * 3.1)) + h11(i) * 6.28) * amp;   // Scatter
  return 0.; }                                                          // Still
vec3 lampColour(float i, out float lv){
  vec2 q = vec2(lampX(i), 0.); vec3 s = vec3(0.);
  for(int k = 0; k < 4; k++){ q.y = .15 + .23 * float(k); s += unpremul(texture(InputTexture, q * MaxUV)); }
  s *= .25; lv = max(s.r, max(s.g, s.b));
  vec3 c = lv > .02 ? s / lv : vec3(1.);
  return mix(c, vec3(1.), Colour); }
void main(){
  vec4 cin = texture(InputTexture, uv * MaxUV);
  vec2 p = vec2(uv.x * Aspect, FromBottom > .5 ? uv.y : 1. - uv.y);       // y = distance from the lamp row
  float haze = mix(1., .25 + 1.3 * fbm(vec2(p.x * 2.2, p.y * 3.) + vec2(Time * .07, -Time * .11)), Haze);
  float env = mix(1., .25 + .75 * exp(-BeatFrac * 6.), Pulse);
  vec3 o = vec3(0.);
  for(int k = 0; k < 20; k++){ float i = float(k); if(i >= N) break;
    vec2 L = vec2(lampX(i) * Aspect, -.02);
    float a = aim(i); vec2 dir = vec2(sin(a), cos(a)), d = p - L;
    float along = dot(d, dir); if(along <= 0.) continue;
    float across = abs(d.x * dir.y - d.y * dir.x);
    float w = .004 + along * (.015 + Width * .12);                          // the cone opens with distance
    float lv; vec3 lc = lampColour(i, lv);
    float bright = mix(1., smoothstep(.04, .5, lv), Follow);
    o += lc * (exp(-across / w) * .9 + exp(-across * across / (w * w * .15)) * .7) * exp(-along * .6) * bright * 1.3;   // bright core, soft glow round it
    o += lc * exp(-length(d) * 90.) * 1.2 * bright; }                      // the lens itself
  o *= haze * env;
  vec3 rgb = min(unpremul(cin) * cin.a * Image + o, vec3(1.));
  fragColor = vec4(rgb, max(cin.a * Image, max(rgb.r, max(rgb.g, rgb.b))));
}
)";
