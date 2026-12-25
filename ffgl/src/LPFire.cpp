// LP Fire – Lightpad's fire for Resolume. Whatever moves (or whatever is bright / has an edge) in the clip catches fire:
// a heat field is fed by the picture every frame, rises, flickers sideways and cools into flame tongues.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_SOURCE, P_SENS, P_AMOUNT, P_HEIGHT, P_TURB, P_COLOUR, P_IMAGE, P_WHITE, P_COUNT };

class LPFire : public CFFGLPlugin
{
public:
	LPFire()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_SOURCE, "Source (shapes - motion)", FF_TYPE_STANDARD );
		SetParamInfof( P_SENS, "Sensitivity", FF_TYPE_STANDARD );
		SetParamInfof( P_AMOUNT, "Amount", FF_TYPE_STANDARD );
		SetParamInfof( P_HEIGHT, "Flame height", FF_TYPE_STANDARD );
		SetParamInfof( P_TURB, "Turbulence", FF_TYPE_STANDARD );
		SetParamInfof( P_COLOUR, "Colour (fire - gas)", FF_TYPE_STANDARD );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
		SetParamInfof( P_WHITE, "White-hot core", FF_TYPE_STANDARD );
		// what burns, how easily it catches, how strong the fire is – only the shown name changes (Resolume asks for it when the event is raised), so saved clips keep their values
		SetParamDisplayName( P_SOURCE, "Shape - Movement", true ); SetParamDisplayName( P_SENS, "Ignite easily", true ); SetParamDisplayName( P_AMOUNT, "Fire strength", true );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override;
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override;
	FFResult DeInitGL() override;
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

private:
	float p[ P_COUNT ] = { .5f, .5f, .7f, .5f, .5f, 0.f, .8f, .25f };
	FFGLShader heatSh, prevSh, outSh;
	FFGLScreenQuad quad;
	lp::Target heat[ 2 ], prev;
	int cur = 0;
	lp::Clock clock;
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPFire >, "LPFI", "LP Fire", 2, 1, 1, 0, FF_EFFECT,
	"Whatever moves or shines in the clip catches fire", "Lightpad by Ignition House" );

static const std::string HEAT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform sampler2D HeatTex; uniform sampler2D PrevTex;
uniform vec2 MaxUV, Texel, InTexel;
uniform float Time, Dt, Source, Sens, Amount, Height, Turb;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
vec3 inp(vec2 q){ return unpremul(texture(InputTexture, clamp(q, 0., 1.) * MaxUV)); }
void main(){
  float L = luma(inp(uv));
  vec2 ex = vec2(InTexel.x * 2., 0.), ey = vec2(0., InTexel.y * 2.);
  float edge = length(vec2(luma(inp(uv + ex)) - luma(inp(uv - ex)), luma(inp(uv + ey)) - luma(inp(uv - ey))));
  float th = 1. - Sens;
  float shape = max(smoothstep(.35 + th * .6, .55 + th * .45, L), smoothstep(.04 + th * .25, .12 + th * .35, edge));
  float mot = smoothstep(.02 + th * .15, .08 + th * .3, abs(L - texture(PrevTex, uv).r));
  float em = mix(shape, mot, Source) * Amount * 1.25;
  em *= .55 + .9 * vnoise(uv * vec2(70., 35.) + Time * vec2(0., 9.));            // not every pixel catches at once
  float f = Dt * 60.;
  float n1 = fbm(uv * vec2(14., 7.) + vec2(0., -Time * 1.8));
  vec2 off = vec2((n1 - .5) * Turb * 6., 1.1 + Height * 2.4) * Texel * f;       // rise, wave sideways
  vec2 q = uv - off;
  vec2 tx = Texel * 1.5;                                                         // soft spread in all directions – no hard copies of the shapes
  float h = texture(HeatTex, q).r * .36 + (texture(HeatTex, q + vec2(tx.x, 0.)).r + texture(HeatTex, q - vec2(tx.x, 0.)).r) * .2
          + (texture(HeatTex, q + vec2(0., tx.y)).r + texture(HeatTex, q - vec2(0., tx.y)).r) * .12;
  float cool = (.006 + (1. - Height) * .035) * f * (.35 + 1.3 * vnoise(uv * vec2(28., 14.) + vec2(0., -Time * 3.)));   // uneven cooling = tongues
  h = max(h - cool, 0.); h = h + em * .45 * (1. - smoothstep(.6, 1.4, h));   // feeds the fire gently instead of stamping the shape
  fragColor = vec4(min(h, 2.), 0., 0., 1.);
}
)";

static const std::string PREV_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){ fragColor = vec4(luma(unpremul(texture(InputTexture, uv * MaxUV))), 0., 0., 1.); }
)";

static const std::string OUT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform sampler2D HeatTex;
uniform vec2 MaxUV; uniform float Colour, Image, White;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
vec3 hue(vec3 c, float a){ vec3 k = vec3(.57735); float co = cos(a), si = sin(a); return c * co + cross(k, c) * si + k * dot(k, c) * (1. - co); }
void main(){
  vec4 c = texture(InputTexture, uv * MaxUV);
  float h = texture(HeatTex, uv).r;
  // deep red -> orange -> yellow; White decides how far the hottest parts go towards white
  vec3 fire = vec3(1. - exp(-h * 2.4), (1. - exp(-h * h * 2.)) * (.72 + .25 * White), pow(h, 4.) * .85 * White * White);
  fire = max(hue(fire, Colour * 6.2832 * .75), 0.);
  vec3 img = min(c.rgb * Image, vec3(1.));
  vec3 rgb = 1. - (1. - img) * (1. - min(fire, vec3(1.)));        // screen: bright flames over a bright clip don't burn out to white
  fragColor = vec4(rgb, max(c.a, max(rgb.r, max(rgb.g, rgb.b))));
}
)";

FFResult LPFire::InitGL( const FFGLViewportStruct* vp )
{
	if( !heatSh.Compile( lp::VS, HEAT_FS.c_str() ) || !prevSh.Compile( lp::VS, PREV_FS.c_str() ) || !outSh.Compile( lp::VS, OUT_FS.c_str() ) || !quad.Initialise() )
	{
		DeInitGL(); return FF_FAIL;
	}
	return CFFGLPlugin::InitGL( vp );
}

FFResult LPFire::ProcessOpenGL( ProcessOpenGLStruct* pGL )
{
	if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
	const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
	FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
	const float dt = clock.Tick();
	// the flames run at half resolution: softer, fuller fire and cheap on the GPU
	const GLsizei hw = ( in.Width + 1 ) / 2, hh = ( in.Height + 1 ) / 2;
	for( auto& t : heat ) if( t.Ensure( hw, hh, GL_RGBA16F ) ) t.Clear();
	if( prev.Ensure( hw, hh, GL_RGBA16F ) ) prev.Clear();

	glViewport( 0, 0, hw, hh );
	{ // 1. feed + rise + cool the heat field
		ScopedFBOBinding fb( heat[ 1 - cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
		ScopedShaderBinding sb( heatSh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, heat[ cur ].Tex() ); tu.Bind( 2, prev.Tex() );
		heatSh.Set( "InputTexture", 0 ); heatSh.Set( "HeatTex", 1 ); heatSh.Set( "PrevTex", 2 );
		heatSh.Set( "MaxUV", maxUV.s, maxUV.t );
		heatSh.Set( "Texel", 1.f / hw, 1.f / hh );
		heatSh.Set( "InTexel", 1.f / in.Width, 1.f / in.Height );
		heatSh.Set( "Time", (float)fmod( clock.t, 1000.0 ) ); heatSh.Set( "Dt", dt );
		heatSh.Set( "Source", p[ P_SOURCE ] ); heatSh.Set( "Sens", p[ P_SENS ] ); heatSh.Set( "Amount", p[ P_AMOUNT ] );
		heatSh.Set( "Height", p[ P_HEIGHT ] ); heatSh.Set( "Turb", p[ P_TURB ] );
		quad.Draw();
	}
	{ // 2. remember this frame's brightness, to see motion next frame
		ScopedFBOBinding fb( prev.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
		ScopedShaderBinding sb( prevSh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		prevSh.Set( "InputTexture", 0 ); prevSh.Set( "MaxUV", maxUV.s, maxUV.t );
		quad.Draw();
	}
	cur = 1 - cur;
	glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
	{ // 3. the picture + the fire, out to Resolume
		ScopedShaderBinding sb( outSh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, heat[ cur ].Tex() );
		outSh.Set( "InputTexture", 0 ); outSh.Set( "HeatTex", 1 ); outSh.Set( "MaxUV", maxUV.s, maxUV.t );
		outSh.Set( "Colour", p[ P_COLOUR ] ); outSh.Set( "Image", p[ P_IMAGE ] ); outSh.Set( "White", p[ P_WHITE ] );
		quad.Draw();
	}
	return FF_SUCCESS;
}

FFResult LPFire::DeInitGL()
{
	heatSh.FreeGLResources(); prevSh.FreeGLResources(); outSh.FreeGLResources(); quad.Release();
	for( auto& t : heat ) t.Release(); prev.Release();
	return FF_SUCCESS;
}
