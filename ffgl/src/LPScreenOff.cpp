// LP Screen Off – turns the left side, the back wall, the right side or the whole picture black, each with its own control.
// Made for flash buttons: 0 = as usual, 1 = black. A press may jump, the light still goes down and comes back softly.
//  • Strength: the other way round, for a fader: 1 = as usual, 0 = black. Dims the same area as All off
//  • Fade out / Fade in: how long it takes, 0 to 2 seconds
//  • Strip: the whole picture is the LED strip, or the strip lies in the middle of a 1920 x 1200 picture (Auto looks at the shape),
//    or it lies below a 1920 x 1200 projector picture. Then the projector picture is never touched, not even by All off
//  • Put it last on the composition for the LED walls, and one on the projector's own layer with All off
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_LEFTOFF, P_BACKOFF, P_RIGHTOFF, P_ALLOFF, P_OUT, P_IN, P_STRIP, P_LEFT, P_RIGHT, P_STRENGTH, P_COUNT };

class LPScreenOff : public CFFGLPlugin
{
public:
	LPScreenOff()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_LEFTOFF, "Left off", FF_TYPE_STANDARD );
		SetParamInfof( P_BACKOFF, "Back wall off", FF_TYPE_STANDARD );
		SetParamInfof( P_RIGHTOFF, "Right off", FF_TYPE_STANDARD );
		SetParamInfof( P_ALLOFF, "All off", FF_TYPE_STANDARD );
		SetParamInfof( P_OUT, "Fade out", FF_TYPE_STANDARD );
		SetParamInfof( P_IN, "Fade in", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_STRIP, "Strip", 4, p[ P_STRIP ] );
		SetParamElementInfo( P_STRIP, 0, "Auto", 0.f ); SetParamElementInfo( P_STRIP, 1, "Whole picture", 1.f ); SetParamElementInfo( P_STRIP, 2, "Middle of 1920 x 1200", 2.f );
		SetParamElementInfo( P_STRIP, 3, "Bottom of 1920 x 1416", 3.f );
		SetParamInfof( P_LEFT, "Back wall left", FF_TYPE_STANDARD );
		SetParamInfof( P_RIGHT, "Back wall right", FF_TYPE_STANDARD );
		SetParamInfof( P_STRENGTH, "Strength", FF_TYPE_STANDARD );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override;
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override;
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

private:
	float p[ P_COUNT ] = { 0.f, 0.f, 0.f, 0.f, .2f, .35f, 0.f, .375f, .625f, 1.f };
	float now[ 4 ] = { 0.f, 0.f, 0.f, 0.f }; bool first = true;
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock;
};

static const std::string FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Wall; uniform vec4 Strip, Off; uniform float Only;
in vec2 uv; out vec4 fragColor;
void main(){
  vec4 c = texture(InputTexture, uv * MaxUV); vec2 s = (uv - Strip.xy) / Strip.zw; float k = Off.w * (1. - Only);
  if(all(greaterThanEqual(s, vec2(0.))) && all(lessThanEqual(s, vec2(1.)))) k = max(Off.w, s.x < Wall.x ? Off.x : s.x > Wall.y ? Off.z : Off.y);
  fragColor = k <= 0. ? c : vec4(c.rgb * (1. - k), c.a);
}
)" );

FFResult LPScreenOff::InitGL( const FFGLViewportStruct* vp )
{
	if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
	return CFFGLPlugin::InitGL( vp );
}

FFResult LPScreenOff::ProcessOpenGL( ProcessOpenGLStruct* pGL )
{
	if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
	const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ]; const FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
	const float dt = clock.Tick(), W = (float)std::max< int >( 1, currentViewport.width ), H = (float)std::max< int >( 1, currentViewport.height );
	float o[ 4 ];
	for( int i = 0; i < 4; ++i )
	{
		const float to = std::min( 1.f, std::max( 0.f, i == 3 ? 1.f - ( 1.f - p[ P_ALLOFF ] ) * p[ P_STRENGTH ] : p[ i ] ) ), s = p[ to > now[ i ] ? P_OUT : P_IN ], sec = 2.f * s * s, step = sec < .001f ? 1.f : dt / sec;
		if( first ) now[ i ] = to; else now[ i ] = to > now[ i ] ? std::min( to, now[ i ] + step ) : std::max( to, now[ i ] - step );
		o[ i ] = now[ i ] * now[ i ] * ( 3.f - 2.f * now[ i ] );
	}
	first = false;
	const bool whole = p[ P_STRIP ] < .5f ? W / H > 3.f : p[ P_STRIP ] < 1.5f, bottom = p[ P_STRIP ] > 2.5f;
	ScopedShaderBinding sb( sh.GetGLID() ); lp::TexUnits tu; tu.Bind( 0, in.Handle );
	sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
	sh.Set( "Wall", std::min( p[ P_LEFT ], p[ P_RIGHT ] ), std::max( p[ P_LEFT ], p[ P_RIGHT ] ) );
	sh.Set( "Strip", whole ? 0.f : .125f, whole || bottom ? 0.f : .41f, whole ? 1.f : .75f, whole ? 1.f : bottom ? 216.f / 1416.f : .18f );
	sh.Set( "Only", bottom ? 1.f : 0.f );
	sh.Set( "Off", o[ 0 ], o[ 1 ], o[ 2 ], o[ 3 ] );
	quad.Draw();
	return FF_SUCCESS;
}

static CFFGLPluginInfo PluginInfo( PluginFactory< LPScreenOff >, "LPSO", "LP Screen Off", 2, 1, 1, 0, FF_EFFECT,
	"Turns the left side, the back wall, the right side or everything black, softly", "Lightpad by Ignition House" );
