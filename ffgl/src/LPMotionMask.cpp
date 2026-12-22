// LP Motion Mask – keeps only what moves in the clip. Each frame is compared with the one before; pixels that changed
// light up a mask, which fades out again over the Trail time. Still pixels are removed (black or transparent).
//  • Sensitivity: how small a change counts. Noise filter: ignores tiny flicker. Grow: fattens the mask so a moving
//    person reads as a shape, not just edges. Trail: how long a moved area stays visible. Softness: soft mask edge.
//  • Ignore light changes: looks at colour rather than brightness, so a strobe or a light fading doesn't count as motion
//  • Show: the moving parts, the mask itself (black/white, to set it up), or the opposite – only what stands still
// Put it before LP Fire / LP Wire Room / anything else in Resolume and those only get the moving parts.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_SENS, P_NOISE, P_GROW, P_TRAIL, P_SOFT, P_LIGHT, P_SHOW, P_BG, P_COUNT };

class LPMotionMask : public CFFGLPlugin
{
public:
	LPMotionMask()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_SENS, "Sensitivity", FF_TYPE_STANDARD );
		SetParamInfof( P_NOISE, "Noise filter", FF_TYPE_STANDARD );
		SetParamInfof( P_GROW, "Grow", FF_TYPE_STANDARD );
		SetParamInfof( P_TRAIL, "Trail", FF_TYPE_STANDARD );
		SetParamInfof( P_SOFT, "Softness", FF_TYPE_STANDARD );
		SetParamInfof( P_LIGHT, "Ignore light changes", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_SHOW, "Show", 3, p[ P_SHOW ] );
		SetParamElementInfo( P_SHOW, 0, "Moving parts", 0.f ); SetParamElementInfo( P_SHOW, 1, "Mask (set-up)", 1.f ); SetParamElementInfo( P_SHOW, 2, "Still parts", 2.f );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !motSh.Compile( lp::VS, MOT_FS.c_str() ) || !copySh.Compile( lp::VS, COPY_FS.c_str() ) || !outSh.Compile( lp::VS, OUT_FS.c_str() ) || !quad.Initialise() )
		{ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override
	{
		motSh.FreeGLResources(); copySh.FreeGLResources(); outSh.FreeGLResources(); quad.Release();
		for( auto& t : acc ) t.Release(); prev.Release();
		return FF_SUCCESS;
	}
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		const float dt = std::min( clock.Tick(), .1f );
		// the mask is worked out at half resolution: smoother, and cheap on the GPU
		const GLsizei hw = ( in.Width + 1 ) / 2, hh = ( in.Height + 1 ) / 2;
		bool fresh = false;
		for( auto& t : acc ) if( t.Ensure( hw, hh, GL_RGBA16F ) ){ t.Clear(); fresh = true; }
		if( prev.Ensure( hw, hh, GL_RGBA16F ) ) fresh = true;
		const float trail = .03f + p[ P_TRAIL ] * p[ P_TRAIL ] * 4.f;         // seconds for the mask to fade to a third
		glViewport( 0, 0, hw, hh );
		if( !fresh )
		{ // 1. what changed since the last frame, added to the fading mask
			ScopedFBOBinding fb( acc[ 1 - cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			ScopedShaderBinding sb( motSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, prev.Tex() ); tu.Bind( 2, acc[ cur ].Tex() );
			motSh.Set( "InputTexture", 0 ); motSh.Set( "PrevTex", 1 ); motSh.Set( "AccTex", 2 );
			motSh.Set( "MaxUV", maxUV.s, maxUV.t ); motSh.Set( "Texel", 1.f / hw, 1.f / hh );
			motSh.Set( "Sens", p[ P_SENS ] ); motSh.Set( "Noise", p[ P_NOISE ] ); motSh.Set( "Grow", p[ P_GROW ] );
			motSh.Set( "Light", p[ P_LIGHT ] ); motSh.Set( "Keep", std::exp( -dt / trail ) );
			quad.Draw();
			cur = 1 - cur;
		}
		{ // 2. remember this frame
			ScopedFBOBinding fb( prev.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			ScopedShaderBinding sb( copySh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle );
			copySh.Set( "InputTexture", 0 ); copySh.Set( "MaxUV", maxUV.s, maxUV.t );
			quad.Draw();
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		{ // 3. the clip through the mask
			ScopedShaderBinding sb( outSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, acc[ cur ].Tex() );
			outSh.Set( "InputTexture", 0 ); outSh.Set( "AccTex", 1 ); outSh.Set( "MaxUV", maxUV.s, maxUV.t );
			outSh.Set( "Texel", 1.f / hw, 1.f / hh ); outSh.Set( "Soft", p[ P_SOFT ] );
			outSh.Set( "Show", p[ P_SHOW ] ); outSh.Set( "Bg", p[ P_BG ] );
			quad.Draw();
		}
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .55f, .35f, .35f, .3f, .35f, .5f, 0.f, 0.f };
	lp::Target acc[ 2 ], prev; int cur = 0;
	FFGLShader motSh, copySh, outSh; FFGLScreenQuad quad; lp::Clock clock;
	static const std::string MOT_FS, COPY_FS, OUT_FS;
};

const std::string LPMotionMask::MOT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture, PrevTex, AccTex; uniform vec2 MaxUV, Texel;
uniform float Sens, Noise, Grow, Light, Keep;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
// how different this frame is from the last one at a point. With "ignore light changes" up, colour counts more than
// brightness, so a whole picture getting brighter or darker (strobe, dimmer) doesn't read as movement
float change(vec2 p){
  p = clamp(p, Texel * .5, 1. - Texel * .5);                       // stay inside the picture (no wrap-around at the edges)
  vec3 a = unpremul(texture(InputTexture, p * MaxUV)), b = texture(PrevTex, p).rgb;
  float la = luma(a), lb = luma(b);
  float raw = max(max(abs(a.r - b.r), abs(a.g - b.g)), abs(a.b - b.b));
  vec3 ca = a / (la + .08), cb = b / (lb + .08);
  float chroma = length(ca - cb) * .35 * min(la, lb) / max(max(la, lb), .02);
  float shape = abs(la - lb) / (max(la, lb) + .15) * .5;          // relative brightness change still counts a little
  return mix(raw, max(chroma, shape * (1. - Light)), Light);
}
void main(){
  // noise filter: average the change over a small area. Grow: take the strongest change in a wider area
  float r = 1. + Noise * 3.;
  float avg = 0.;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++) avg += change(uv + vec2(x, y) * Texel * r);
  avg /= 9.;
  float g = Grow * 10.;
  float grown = avg;
  if(g > .5) for(int i = 0; i < 8; i++){ float a = float(i) * .7854; vec2 o = vec2(cos(a), sin(a)) * Texel * g;
    grown = max(grown, change(uv + o) * .85); grown = max(grown, change(uv + o * .5) * .95); }
  float th = mix(.35, .015, Sens);                                  // smallest change that counts
  float m = smoothstep(th, th * 1.8 + .02, mix(avg, grown, step(.5, g)));
  float prevM = texture(AccTex, uv).r;
  fragColor = vec4(max(m, prevM * Keep), 0., 0., 1.);
}
)";

const std::string LPMotionMask::COPY_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){ fragColor = vec4(unpremul(texture(InputTexture, uv * MaxUV)), 1.); }
)";

const std::string LPMotionMask::OUT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture, AccTex; uniform vec2 MaxUV, Texel;
uniform float Soft, Show, Bg;
in vec2 uv; out vec4 fragColor;
void main(){
  // softness: blur the mask a little
  float s = Soft * 6.;
  float m = texture(AccTex, uv).r;
  if(s > .3){ float sum = m * 2., w = 2.;
    for(int i = 0; i < 12; i++){ float a = float(i) * .5236; vec2 o = vec2(cos(a), sin(a)) * Texel * s;
      sum += texture(AccTex, clamp(uv + o, 0., 1.)).r + texture(AccTex, clamp(uv + o * .5, 0., 1.)).r; w += 2.; }
    m = sum / w; }
  m = clamp(m, 0., 1.);
  vec4 c = texture(InputTexture, uv * MaxUV);
  if(Show > .5 && Show < 1.5){ fragColor = vec4(vec3(m), 1.); return; }   // the mask itself, to set it up
  float k = Show > 1.5 ? 1. - m : m;
  fragColor = Bg > .5 ? c * k : vec4(c.rgb * k, 1.);
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPMotionMask >, "LPMM", "LP Motion Mask", 2, 1, 1, 0, FF_EFFECT,
	"Keeps only what moves in the clip – still pixels are removed", "Lightpad by Ignition House" );
