// LP Glide Out – shows the clip on the back wall and lets its outermost pixels glide out along the side screens, like a slit-scan.
// The side screens stand at 90 degrees to the back wall, so the picture seems to run on past its own edge and into the room.
//  • Each side remembers its edge of the picture as a row of narrow columns; a column's number is how far the glide had come when it was
//    made. Turning Speed therefore only changes what comes next, and it runs just as evenly at 30 as at 60 frames a second.
//  • Edge depth: how far in from the edge the light is gathered. Softness: smooths nervous edges. Fade out: darker towards the end.
//  • Push on hit: the glide gets a shove on the beat or the kick
//  • Strip: the whole picture is the LED strip, or the strip lies in the middle of a 1920 x 1200 picture (Auto looks at the shape)
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_AMOUNT, P_SIDES, P_BACK, P_SPEED, P_DEPTH, P_SOFT, P_FADE, P_BRIGHT, P_HIT, P_TRIG, P_RATE, P_KSENS, P_STRIP, P_LEFT, P_RIGHT, P_COUNT, P_FFT = P_COUNT };
static const int RING = 1024; static const double SIDE = 900.0;     // columns kept, and columns along one side

class LPGlideOut : public CFFGLPlugin
{
public:
	LPGlideOut()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_AMOUNT, "Amount", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_SIDES, "Sides", 2, p[ P_SIDES ] );
		SetParamElementInfo( P_SIDES, 0, "Glide out", 0.f ); SetParamElementInfo( P_SIDES, 1, "Mirrored copies", 1.f );
		SetOptionParamInfo( P_BACK, "Back wall", 3, p[ P_BACK ] );
		SetParamElementInfo( P_BACK, 0, "As it is", 0.f ); SetParamElementInfo( P_BACK, 1, "Whole picture", 1.f ); SetParamElementInfo( P_BACK, 2, "Fill (crop)", 2.f );
		SetParamInfof( P_SPEED, "Speed", FF_TYPE_STANDARD );
		SetParamInfof( P_DEPTH, "Edge depth", FF_TYPE_STANDARD );
		SetParamInfof( P_SOFT, "Softness", FF_TYPE_STANDARD );
		SetParamInfof( P_FADE, "Fade out", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Side brightness", FF_TYPE_STANDARD );
		SetParamInfof( P_HIT, "Push on hit", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" }; const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_STRIP, "Strip", 3, p[ P_STRIP ] );
		SetParamElementInfo( P_STRIP, 0, "Auto", 0.f ); SetParamElementInfo( P_STRIP, 1, "Whole picture", 1.f ); SetParamElementInfo( P_STRIP, 2, "Middle of 1920 x 1200", 2.f );
		SetParamInfof( P_LEFT, "Back wall left", FF_TYPE_STANDARD );
		SetParamInfof( P_RIGHT, "Back wall right", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override;
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override;
	FFResult DeInitGL() override
	{
		edgeSh.FreeGLResources(); ringSh.FreeGLResources(); outSh.FreeGLResources(); quad.Release();
		edge[ 0 ].Release(); edge[ 1 ].Release(); ring.Release(); return FF_SUCCESS;
	}
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

private:
	float p[ P_COUNT ] = { 1.f, 0.f, 0.f, .35f, .3f, .4f, .5f, .65f, 0.f, 2.f, 1.f, .5f, 0.f, .375f, .625f };
	lp::Target edge[ 2 ], ring; int cur = 0; double head = 0;
	FFGLShader edgeSh, ringSh, outSh; FFGLScreenQuad quad;
	float kick = 0; long long lastHit = -1;
	std::vector< float > fft; lp::Trigger trig; lp::Clock clock; lp::Beat beat;
};

// one column holding the light at the edges: lower half = left edge, upper half = right edge
static const std::string EDGE_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture, Before; uniform vec2 MaxUV; uniform vec4 Src; uniform float Depth, K;
in vec2 uv; out vec4 fragColor;
void main(){
  bool right = uv.y > .5; float y = fract(uv.y * 2.); vec4 c = vec4(0.);
  for(int i = 0; i < 32; i++){
    float f = (float(i) + .5) / 32., a = Depth * f;
    vec4 t = texture(InputTexture, clamp(Src.xy + vec2(right ? 1. - a : a, y) * Src.zw, 0., 1.) * MaxUV);
    c = max(c, min(t, vec4(1.)) * (1. - .5 * f));
  }
  fragColor = mix(texture(Before, uv), c, K);
}
)" );
// writes the columns the glide has passed since the last frame, from the edge as it was to the edge as it is now
static const std::string RING_FS = std::string( R"(#version 410 core
uniform sampler2D Was, Now; uniform float From, To;
in vec2 uv; out vec4 fragColor;
void main(){ fragColor = mix(texture(Was, vec2(.5, uv.y)), texture(Now, vec2(.5, uv.y)), clamp(mix(From, To, uv.x), 0., 1.)); }
)" );
static const std::string OUT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture, Ring; uniform vec2 MaxUV, Wall; uniform vec4 Src, Strip;
uniform float Amount, Mirror, Head, Long, Cols, Rows, Fade, Bright;
in vec2 uv; out vec4 fragColor;
vec4 inp(vec2 q){ return texture(InputTexture, clamp(q, 0., 1.) * MaxUV); }
vec4 at(float c, float y){ return texture(Ring, vec2((mod(c, Cols) + .5) / Cols, y)); }
void main(){
  vec4 was = inp(uv), c; vec2 s = (uv - Strip.xy) / Strip.zw;
  if(any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))){ fragColor = was; return; }      // outside the LED strip: leave it alone
  float w = max(Wall.y - Wall.x, .001);
  if(s.x >= Wall.x && s.x <= Wall.y) c = inp(Src.xy + vec2((s.x - Wall.x) / w, s.y) * Src.zw);
  else {
    bool right = s.x > Wall.y;
    float gone = right ? s.x - Wall.y : Wall.x - s.x, d = gone / max(right ? 1. - Wall.y : Wall.x, .001);   // 0 at the back wall, 1 at the far end
    if(Mirror > .5){
      float n = gone / w, k = floor(n), f = n - k; if(mod(k, 2.) > .5) f = 1. - f;
      c = inp(Src.xy + vec2(right ? 1. - f : f, s.y) * Src.zw);
    } else {
      float h = Head - 1. - d * Long, i = floor(h), y = clamp(s.y, .5 / Rows, 1. - .5 / Rows) * .5 + (right ? .5 : 0.);
      c = mix(at(i, y), at(i + 1., y), h - i);
    }
    c *= Bright * mix(1., (1. - d) * (1. - d) * (1. - .25 * Fade) + .25 * (1. - Fade), Fade);
  }
  fragColor = mix(was, min(c, vec4(1.)), Amount);
}
)" );

FFResult LPGlideOut::InitGL( const FFGLViewportStruct* vp )
{
	if( !edgeSh.Compile( lp::VS, EDGE_FS.c_str() ) || !ringSh.Compile( lp::VS, RING_FS.c_str() ) || !outSh.Compile( lp::VS, OUT_FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
	return CFFGLPlugin::InitGL( vp );
}

FFResult LPGlideOut::ProcessOpenGL( ProcessOpenGLStruct* pGL )
{
	if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
	const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; const FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
	const float dt = clock.Tick(), W = (float)std::max< int >( 1, currentViewport.width ), H = (float)std::max< int >( 1, currentViewport.height );
	// the beat
	float tempo; const double b = beat.Update( this->bpm, barPhase, dt, tempo );
	{ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), p[ P_RATE ], b, tempo, fft, dt, p[ P_KSENS ] );
	if( (long long)t.hit != lastHit ){ if( lastHit >= 0 ) kick = 1.f; lastHit = (long long)t.hit; }
	kick *= std::exp( -dt / .3f );
	// where the LED strip is, and which part of the picture goes on the back wall
	const bool whole = p[ P_STRIP ] < .5f ? W / H > 3.f : p[ P_STRIP ] < 1.5f;
	const float S[ 4 ] = { whole ? 0.f : .125f, whole ? 0.f : .41f, whole ? 1.f : .75f, whole ? 1.f : .18f };
	const float wl = std::min( p[ P_LEFT ], p[ P_RIGHT ] ), wr = std::max( std::max( p[ P_LEFT ], p[ P_RIGHT ] ), wl + .001f );
	float R[ 4 ] = { S[ 0 ] + wl * S[ 2 ], S[ 1 ], ( wr - wl ) * S[ 2 ], S[ 3 ] };
	if( p[ P_BACK ] > .5f )
	{
		const float wall = R[ 2 ] * W / ( R[ 3 ] * H ), pic = W / H; float fw = 1.f, fh = 1.f;
		if( p[ P_BACK ] > 1.5f ){ if( pic > wall ) fw = wall / pic; else fh = pic / wall; }
		R[ 0 ] = .5f - fw * .5f; R[ 1 ] = .5f - fh * .5f; R[ 2 ] = fw; R[ 3 ] = fh;
	}
	// how far the glide moves this frame: Speed is pixels a second on a 1440 wide strip, where a side is 540 long
	const double step = std::min( 200.0, (double)( 600.f * p[ P_SPEED ] * p[ P_SPEED ] * ( 1.f + kick * p[ P_HIT ] * 5.f ) ) / 540.0 * SIDE * dt );
	const GLsizei rows = (GLsizei)std::max( 32, std::min( 1080, (int)( S[ 3 ] * H + .5f ) ) );
	bool fresh = ring.Ensure( RING, rows * 2, GL_RGBA8 ); if( fresh ) ring.Clear();
	for( auto& e : edge ) if( e.Ensure( 1, rows * 2, GL_RGBA16F ) ){ e.Clear(); fresh = true; }
	const int was = cur; cur = 1 - cur;
	{
		ScopedFBOBinding fb( edge[ cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT ); glViewport( 0, 0, 1, rows * 2 );
		ScopedShaderBinding sb( edgeSh.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, edge[ was ].Tex() );
		edgeSh.Set( "InputTexture", 0 ); edgeSh.Set( "Before", 1 ); edgeSh.Set( "MaxUV", maxUV.s, maxUV.t ); edgeSh.Set( "Src", R[ 0 ], R[ 1 ], R[ 2 ], R[ 3 ] );
		edgeSh.Set( "Depth", .006f + p[ P_DEPTH ] * p[ P_DEPTH ] * .49f );
		edgeSh.Set( "K", fresh ? 1.f : 1.f - (float)std::exp( -step / ( .05 + p[ P_SOFT ] * p[ P_SOFT ] * 40.0 ) ) );
		quad.Draw();
	}
	const double old = head; head += step; long long a = (long long)std::floor( old ) + 1; const long long z = (long long)std::floor( head );
	if( z >= a )
	{
		ScopedFBOBinding fb( ring.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
		ScopedShaderBinding sb( ringSh.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, edge[ was ].Tex() ); tu.Bind( 1, edge[ cur ].Tex() );
		ringSh.Set( "Was", 0 ); ringSh.Set( "Now", 1 );
		while( a <= z )                                                  // twice when the row of columns starts over
		{
			const int x = (int)( a % RING ), n = (int)std::min< long long >( z - a + 1, RING - x );
			glViewport( x, 0, n, rows * 2 );
			ringSh.Set( "From", (float)( ( a - .5 - old ) / step ) ); ringSh.Set( "To", (float)( ( a + n - .5 - old ) / step ) );
			quad.Draw(); a += n;
		}
	}
	if( head > RING * 4096.0 ) head -= RING * 4095.0;                    // keep the numbers small
	glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
	ScopedShaderBinding sb( outSh.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, ring.Tex() );
	outSh.Set( "InputTexture", 0 ); outSh.Set( "Ring", 1 ); outSh.Set( "MaxUV", maxUV.s, maxUV.t ); outSh.Set( "Wall", wl, wr );
	outSh.Set( "Src", R[ 0 ], R[ 1 ], R[ 2 ], R[ 3 ] ); outSh.Set( "Strip", S[ 0 ], S[ 1 ], S[ 2 ], S[ 3 ] );
	outSh.Set( "Amount", p[ P_AMOUNT ] ); outSh.Set( "Mirror", p[ P_SIDES ] ); outSh.Set( "Head", (float)std::fmod( head, (double)RING ) + (float)RING );
	outSh.Set( "Long", (float)SIDE ); outSh.Set( "Cols", (float)RING ); outSh.Set( "Rows", (float)rows ); outSh.Set( "Fade", p[ P_FADE ] ); outSh.Set( "Bright", p[ P_BRIGHT ] * 1.6f );
	quad.Draw();
	return FF_SUCCESS;
}

static CFFGLPluginInfo PluginInfo( PluginFactory< LPGlideOut >, "LPGO", "LP Glide Out", 2, 1, 1, 0, FF_EFFECT,
	"The edge of the back wall's picture glides out along the side screens, like a slit-scan", "Lightpad by Ignition House" );
