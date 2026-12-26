// LP Line Draw – draws the clip with thin glowing lines: the bright parts lift the lines, the dark parts let them lie flat.
//  • Lines, Lift, Thickness and Glow; Direction: lying or standing lines
//  • Resting lines: how much of the flat lines you see where the clip is dark
//  • Calm: the lines follow the clip slowly, so a nervous clip becomes soft
//  • Colour: from the clip or one tint. Image: the clip itself underneath
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_LINES, P_LIFT, P_THICK, P_GLOW, P_REST, P_CALM, P_THRESH, P_COLMODE, P_HUE, P_SAT, P_CORE, P_DIR, P_HIDE, P_BRIGHT, P_IMAGE, P_COUNT };

class LPLineDraw : public CFFGLPlugin
{
public:
	LPLineDraw()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_LINES, "Lines (4-60)", FF_TYPE_STANDARD );
		SetParamInfof( P_LIFT, "Lift", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Glow", FF_TYPE_STANDARD );
		SetParamInfof( P_REST, "Resting lines", FF_TYPE_STANDARD );
		SetParamInfof( P_CALM, "Calm", FF_TYPE_STANDARD );
		SetParamInfof( P_THRESH, "Threshold", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLMODE, "Colour", 2, p[ P_COLMODE ] );
		SetParamElementInfo( P_COLMODE, 0, "From the clip", 0.f ); SetParamElementInfo( P_COLMODE, 1, "Tint", 1.f );
		SetParamInfof( P_HUE, "Tint hue", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetParamInfof( P_CORE, "White core", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_DIR, "Direction", 2, p[ P_DIR ] );
		SetParamElementInfo( P_DIR, 0, "Lying lines", 0.f ); SetParamElementInfo( P_DIR, 1, "Standing lines", 1.f );
		SetParamInfof( P_HIDE, "Hide behind", FF_TYPE_BOOLEAN );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !downSh.Compile( lp::VS, DOWN_FS.c_str() ) || !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); downSh.FreeGLResources(); quad.Release(); soft[ 0 ].Release(); soft[ 1 ].Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const float dt = clock.Tick();
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		// 1. a small, soft copy of the clip that follows it at the speed Calm allows
		const GLsizei sw = std::max( 8, (int)currentViewport.width / 4 ), shh = std::max( 8, (int)currentViewport.height / 4 );
		bool fresh = false; for( auto& s : soft ) if( s.Ensure( sw, shh, GL_RGBA16F ) ){ s.Clear(); fresh = true; }
		const int to = 1 - cur; const float c = p[ P_CALM ], k = fresh || c <= 0.f ? 1.f : 1.f - std::exp( -dt / ( .01f + c * c * 1.5f ) );
		{
			ScopedFBOBinding fb( soft[ to ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			glViewport( 0, 0, sw, shh );
			ScopedShaderBinding sb( downSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, soft[ cur ].Tex() );
			downSh.Set( "InputTexture", 0 ); downSh.Set( "Before", 1 ); downSh.Set( "MaxUV", maxUV.s, maxUV.t ); downSh.Set( "Step", 1.f / sw, 1.f / shh ); downSh.Set( "K", k );
			quad.Draw();
		}
		cur = to;
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, soft[ cur ].Tex() ); tu.Bind( 1, in.Handle );
		sh.Set( "Soft", 0 ); sh.Set( "InputTexture", 1 ); sh.Set( "MaxUV", maxUV.s, maxUV.t ); sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Lines", std::floor( 4.f + p[ P_LINES ] * 56.f + .5f ) ); sh.Set( "Lift", p[ P_LIFT ] * p[ P_LIFT ] * .45f ); sh.Set( "Thick", .55f + p[ P_THICK ] * p[ P_THICK ] * 7.f );
		sh.Set( "Glow", p[ P_GLOW ] ); sh.Set( "Rest", p[ P_REST ] * p[ P_REST ] ); sh.Set( "Thresh", p[ P_THRESH ] * .8f );
		sh.Set( "ColMode", p[ P_COLMODE ] ); sh.Set( "Hue", p[ P_HUE ] ); sh.Set( "Sat", p[ P_SAT ] ); sh.Set( "Core", p[ P_CORE ] );
		sh.Set( "Dir", p[ P_DIR ] ); sh.Set( "Hide", p[ P_HIDE ] ); sh.Set( "Bright", p[ P_BRIGHT ] * 1.4f ); sh.Set( "Image", p[ P_IMAGE ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .32f, .5f, .15f, .35f, .3f, .3f, .05f, 0.f, .08f, .9f, .2f, 0.f, 1.f, .7f, 0.f };
	lp::Target soft[ 2 ]; int cur = 0;
	FFGLShader sh, downSh; FFGLScreenQuad quad; lp::Clock clock;
	static const std::string FS, DOWN_FS;
};

const std::string LPLineDraw::DOWN_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture, Before; uniform vec2 MaxUV, Step; uniform float K;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){
  vec3 c = vec3(0.); float n = 0.;
  for(int y = -2; y <= 2; y++) for(int x = -2; x <= 2; x++){ float w = exp(-float(x * x + y * y) * .35); vec4 t = texture(InputTexture, clamp(uv + vec2(x, y) * Step * .6, 0., 1.) * MaxUV); c += min(t.rgb, vec3(1.)) * w; n += w; }
  fragColor = vec4(mix(texture(Before, uv).rgb, c / n, K), 1.);
}
)";

const std::string LPLineDraw::FS = std::string( R"(#version 410 core
uniform sampler2D Soft, InputTexture; uniform vec2 Res, MaxUV;
uniform float Lines, Lift, Thick, Glow, Rest, Thresh, ColMode, Hue, Sat, Core, Dir, Hide, Bright, Image;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_HUE + R"(
void main(){
  bool st = Dir > .5;                                               // standing lines: the same thing turned a quarter
  vec2 q = st ? uv.yx : uv; float len = st ? Res.x : Res.y, wide = st ? Res.x / Res.y : 1., px = Res.y / 216.;
  float n = floor(Lines * wide + .5), lift = Lift / wide, w = Thick * px, gl = (1.5 + Glow * 9.) * px;
  float j0 = floor(q.y * n), vis = 1.; int back = int(ceil(lift * n)) + 1;
  vec3 col = vec3(0.);
  // from the nearest line this pixel can belong to (just above it) and down: a lifted line below hides those behind it
  for(int k = 30; k >= -1; k--){
    if(k > back) continue;
    float j = j0 - float(k), y = (j + .5) / n;
    vec2 at = st ? vec2(y, q.x) : vec2(q.x, y);
    vec3 v = textureLod(Soft, clamp(at, 0., 1.), 0.).rgb;
    float a = clamp((max(max(v.r, v.g), v.b) - Thresh) / max(1. - Thresh, .05), 0., 1.), y0 = (y + a * lift) * len;
    float s = st ? dFdy(y0) : dFdx(y0), d = abs(q.y * len - y0) / sqrt(1. + s * s), ok = step(0., j) * step(j, n - 1.);
    float l = exp(-d * d / (w * w)), go = exp(-d / gl) * Glow * .35;
    vec3 c = ColMode < .5 ? mix(vec3(1.), v / max(max(v.r, max(v.g, v.b)), .02), Sat * smoothstep(0., .06, max(v.r, max(v.g, v.b)))) : hue(Hue, Sat);
    float li = Rest + (1. - Rest) * sqrt(a);
    col += (mix(c, vec3(1.), Core * l * a) * l + c * go) * li * ok * vis;
    if(Hide > .5) vis *= mix(1., smoothstep(-w, w * .5 + px, q.y * len - y0), ok * smoothstep(.02, .2, a));
  }
  col = 1. - exp(-col * Bright * 1.5);
  vec4 clip = texture(InputTexture, uv * MaxUV);
  fragColor = vec4(col + clip.rgb * Image, 1.);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPLineDraw >, "LPLD", "LP Line Draw", 2, 1, 1, 0, FF_EFFECT,
	"Draws the clip with thin glowing lines that rise where the clip is bright", "Lightpad by Ignition House" );
