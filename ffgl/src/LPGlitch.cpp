// LP Column Glitch – breaks the picture apart along the wall's columns on the beat and lets it pull itself together
// between hits. Each hit picks columns that slip, split their colours, freeze on an old frame, smear one line down the
// whole column, invert or drop out – so it tears exactly along the module columns instead of across the screen.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_RATE, P_COLS, P_AMOUNT, P_DECAY, P_SLIP, P_SPLIT, P_FREEZE, P_SMEAR, P_DROP, P_TRIG, P_KSENS, P_BPAT, P_BLEN, P_S1, P_SLAST = P_S1 + 15, P_WALL, P_EDGE, P_COUNT, P_FFT = P_COUNT };

class LPGlitch : public CFFGLPlugin
{
public:
	LPGlitch()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 ); p[ P_EDGE ] = .5f;
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat", "1/8 beat" };
		const float rv[] = { .25f, .5f, 1.f, 2.f, 4.f, 8.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_COLS, "Columns (1-20)", FF_TYPE_STANDARD );
		SetParamInfof( P_AMOUNT, "Amount", FF_TYPE_STANDARD );
		SetParamInfof( P_DECAY, "Decay (snap back - hold)", FF_TYPE_STANDARD );
		SetParamInfof( P_SLIP, "Slip", FF_TYPE_STANDARD );
		SetParamInfof( P_SPLIT, "RGB split", FF_TYPE_STANDARD );
		SetParamInfof( P_FREEZE, "Freeze", FF_TYPE_STANDARD );
		SetParamInfof( P_SMEAR, "Smear", FF_TYPE_STANDARD );
		SetParamInfof( P_DROP, "Invert / drop out", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		LP_PATTERN_PARAMS( P_BPAT, p );
		LP_WALL_PARAM( P_WALL, p );
		SetParamInfof( P_EDGE, "Edge line", FF_TYPE_STANDARD );           // the bright seam: 0 = none, .5 = as it always was
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );          // Resolume fills this with the audio spectrum
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !copySh.Compile( lp::VS, COPY_FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); copySh.FreeGLResources(); quad.Release(); held.Release(); return FF_SUCCESS; }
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
		ReadFFT(); const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ], (int)( p[ P_BPAT ] + .5f ), (int)( p[ P_BLEN ] + .5f ), lp::PatBits( p + P_S1 ) );
		const long long hit = (long long)t.hit;
		const bool fresh = held.Ensure( in.Width, in.Height, GL_RGBA8 );
		if( fresh || hit != lastHit )
		{ // a new hit: keep this frame – frozen columns show it until the next hit
			lastHit = hit;
			glViewport( 0, 0, in.Width, in.Height );
			ScopedFBOBinding fb( held.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			ScopedShaderBinding sb( copySh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle );
			copySh.Set( "InputTexture", 0 ); copySh.Set( "MaxUV", maxUV.s, maxUV.t );
			quad.Draw();
			glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		}
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, held.Tex() );
		sh.Set( "InputTexture", 0 ); sh.Set( "Held", 1 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
		sh.Set( "Hit", t.hit ); sh.Set( "Sec", t.since );
		sh.Set( "N", p[ P_WALL ] > .5f ? (float)lp::WALL_N : (float)lp::Columns( p[ P_COLS ] ) ); sh.Set( "Wall", p[ P_WALL ] ); sh.Set( "Amount", p[ P_AMOUNT ] ); sh.Set( "Decay", p[ P_DECAY ] );
		sh.Set( "Slip", p[ P_SLIP ] ); sh.Set( "Split", p[ P_SPLIT ] ); sh.Set( "Freeze", p[ P_FREEZE ] ); sh.Set( "Smear", p[ P_SMEAR ] ); sh.Set( "Drop", p[ P_DROP ] ); sh.Set( "Edge", p[ P_EDGE ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 1.f, 1.f, .5f, .3f, .6f, .4f, .3f, .3f, .2f, 0.f, .5f };
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig;

	FFGLShader sh, copySh; FFGLScreenQuad quad; lp::Target held; lp::Clock clock; lp::Beat beat; long long lastHit = -1;
	static const std::string FS, COPY_FS;
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPGlitch >, "LPGL", "LP Column Glitch", 2, 1, 1, 0, FF_EFFECT,
	"Tears the picture apart along the wall's columns on the beat", "Lightpad by Ignition House" );

const std::string LPGlitch::COPY_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV; in vec2 uv; out vec4 fragColor;
void main(){ fragColor = texture(InputTexture, uv * MaxUV); }
)" );

const std::string LPGlitch::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform sampler2D Held; uniform vec2 MaxUV;
uniform float Hit, Sec, N, Amount, Decay, Slip, Split, Freeze, Smear, Drop, Edge;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_WALL + R"(
vec4 src(vec2 q, bool frozen){ q = vec2(q.x, fract(q.y)); return frozen ? texture(Held, q) : texture(InputTexture, q * MaxUV); }
void main(){
  float c = Wall > .5 ? wallAt(uv.x) : min(floor(uv.x * N), N - 1.), r = h11(Hit * 17.31 + c * 3.17);
  float env = exp(-Sec * mix(14., .4, Decay));                           // the tear on the hit, pulling back together
  bool on = c >= 0. && r < Amount;                                                   // this column glitches on this hit
  vec2 q = uv; vec4 o;
  if(!on || env < .01){ o = texture(InputTexture, uv * MaxUV); }
  else {
    float a = env, h1 = h11(c * 9.1 + Hit), h2 = h11(c * 5.3 + Hit * 1.7), h3 = h11(c * 2.9 + Hit * 3.1), h4 = h11(c * 7.7 + Hit * .37);
    q.y += (h1 - .5) * Slip * .9 * a;                                       // slip the whole column up or down
    q.y += floor(uv.y * (6. + h2 * 30.)) / 40. * (h3 - .5) * Slip * .5 * a;  // ... in blocks
    bool frozen = h2 < Freeze;
    if(h3 < Smear) q.y = mix(q.y, h4, smoothstep(0., .3, a));               // one line stretched down the column
    float sp = (h4 - .5) * Split * .06 * a;
    vec4 base = src(q, frozen);
    o = vec4(src(q + vec2(sp, 0.), frozen).r, base.g, src(q - vec2(sp, 0.), frozen).b, base.a);
    if(h1 < Drop * .5) o.rgb = o.a - o.rgb;                                // invert (premultiplied)
    else if(h1 > 1. - Drop * .35) o.rgb *= 1. - a;                         // drop out to black
    float edge = smoothstep(.0, .02, abs(Wall > .5 ? (uv.x - wallX(c)) * 20. : fract(uv.x * N) - .5) - .47);     // a hard bright seam along the torn column edges
    o.rgb += vec3(edge) * a * Edge * o.a; }
  fragColor = vec4(min(o.rgb, vec3(o.a)), o.a);
}
)";
