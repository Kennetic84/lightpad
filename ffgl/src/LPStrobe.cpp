// LP Strobe – a beat-locked blinder for techno. Darkens the clip and hits it with flashes on Resolume's BPM, either the
// whole frame or column by column (chase, bounce, random, centre-out) – with 20 columns it lines up with a wall built
// from module columns on a 20-slot (e.g. 1440 px) canvas.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_MODE, P_RATE, P_COLS, P_FLASH, P_DECAY, P_DARK, P_COLOUR, P_TRIG, P_KSENS, P_BPAT, P_BLEN, P_S1, P_SLAST = P_S1 + 15, P_WALL, P_FREQ, P_COUNT, P_FFT = P_COUNT };

class LPStrobe : public CFFGLPlugin
{
public:
	LPStrobe()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetOptionParamInfo( P_MODE, "Mode", 6, p[ P_MODE ] );
		const char* modes[] = { "All", "Chase", "Bounce", "Random", "Centre out", "Fill up" };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_MODE, i, modes[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat", "1/8 beat" };
		const float rv[] = { .25f, .5f, 1.f, 2.f, 4.f, 8.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_COLS, "Columns (1-20)", FF_TYPE_STANDARD );
		SetParamInfof( P_FLASH, "Flash", FF_TYPE_STANDARD );
		SetParamInfof( P_DECAY, "Decay (short - long)", FF_TYPE_STANDARD );
		SetParamInfof( P_DARK, "Dark between", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLOUR, "Colour", 5, p[ P_COLOUR ] );
		const char* cols[] = { "White", "Clip", "Gold", "Red", "Blue" };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_COLOUR, i, cols[ i ], (float)i );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		LP_PATTERN_PARAMS( P_BPAT, p );
		LP_WALL_PARAM( P_WALL, p );
		SetParamInfof( P_FREQ, "Frequency (Hz)", FF_TYPE_STANDARD ); SetParamRange( P_FREQ, 0.f, 20.f );   // flashes a second; 0 = Rate / Follow / Beat pattern decide
		// clearer labels, at most 16 characters (Resolume cuts the rest) – the real names stay as they are, saved compositions use them
		SetParamDisplayName( P_COLS, "Column count", false ); SetParamDisplayName( P_FLASH, "Strength", false ); SetParamDisplayName( P_DECAY, "Flash length", false );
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
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ], (int)( p[ P_BPAT ] + .5f ), (int)( p[ P_BLEN ] + .5f ), lp::PatBits( p + P_S1 ) );
		const bool freeRun = p[ P_FREQ ] >= .1f;
		if( freeRun )
		{ // a plain strobe at so many flashes a second. A flash starts on the frame that shows it, so all are equally bright
			phase += dt * p[ P_FREQ ]; since += dt;
			if( phase >= 1. ){ const double n = std::floor( phase ); phase -= n; hits += (long long)n; since = 0; }
			t = lp::Trigger::Out{ (float)( hits % 100000 ), since, 1.f / p[ P_FREQ ] };
		}
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
		sh.Set( "Hit", t.hit ); sh.Set( "HitFrac", t.since / t.per ); sh.Set( "SecPerHit", t.per ); sh.Set( "Free", freeRun ? 1.f : 0.f );
		sh.Set( "Mode", p[ P_MODE ] ); sh.Set( "N", p[ P_WALL ] > .5f ? (float)lp::WALL_N : (float)lp::Columns( p[ P_COLS ] ) ); sh.Set( "Wall", p[ P_WALL ] );
		sh.Set( "Flash", p[ P_FLASH ] ); sh.Set( "Decay", p[ P_DECAY ] ); sh.Set( "Dark", p[ P_DARK ] ); sh.Set( "Colour", p[ P_COLOUR ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 0.f, 1.f, 1.f, .9f, .35f, .7f, 0.f, 0.f, .5f };
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig; double phase = 0; float since = 0; long long hits = 0;   // the free-running strobe

	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPStrobe >, "LPST", "LP Strobe", 2, 1, 1, 0, FF_EFFECT,
	"Beat-locked blinder: whole frame or column chases on the BPM", "Lightpad by Ignition House" );

const std::string LPStrobe::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
uniform float Hit, HitFrac, SecPerHit, Mode, N, Flash, Decay, Dark, Colour, Free;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_WALL + R"(
// how many hits ago this column was last lit (0 = by the current hit), or -1 if it isn't lit in this pattern
float litAgo(float c){
  if(Mode < .5) return 0.;                                                       // All
  if(Mode < 1.5) return mod(Hit - c, N);                                          // Chase: one column per hit, the ones before fade
  if(Mode < 2.5){ float L = max(2. * N - 2., 1.), k = mod(Hit, L); float at = k < N ? k : L - k; return at == c ? 0. : -1.; }   // Bounce
  if(Mode < 3.5){ float pick = floor(h11(Hit * 7.13) * N); return (c == pick || h11(Hit * 3.7 + c * 1.31) < .22) ? 0. : -1.; }  // Random
  if(Mode < 4.5){ float hN = ceil(N * .5), d = abs(c - (N - 1.) * .5); float ring = floor(d + .01); return mod(Hit, hN) == ring ? 0. : -1.; }   // Centre out
  float k = mod(Hit, N); return c <= k ? k - c : -1.;                             // Fill up: left to right, then starts over
}
void main(){
  vec4 cin = texture(InputTexture, uv * MaxUV); vec3 col = unpremul(cin);
  float c = Wall > .5 ? wallAt(uv.x) : min(floor(uv.x * N), N - 1.);
  float ago = c < 0. && Mode > .5 ? -1. : litAgo(c);
  float sec = (max(ago, 0.) + HitFrac) * SecPerHit;
  float env = ago < 0. ? 0. : Free > .5 ? exp(-(max(ago, 0.) + HitFrac) * mix(12., 1.5, Decay)) : exp(-sec * mix(26., 3., Decay));   // free: the length follows the frequency
  vec3 fc = Colour < .5 ? vec3(1.) : Colour < 1.5 ? min(col * 2.2 + .15, vec3(1.)) : Colour < 2.5 ? vec3(1., .75, .3) : Colour < 3.5 ? vec3(1., .1, .05) : vec3(.15, .35, 1.);
  vec3 rgb = col * (1. - Dark) + fc * Flash * env * 1.2;
  rgb = min(rgb, vec3(1.));
  fragColor = vec4(rgb, max(cin.a, max(rgb.r, max(rgb.g, rgb.b))));
}
)";
