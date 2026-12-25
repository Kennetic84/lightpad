// LP Kick Rider – an arcade light trail source: glowing lines race straight ahead over a dark grid and snap 90 degrees
// on every beat or kick. In a break they just keep going. Own build for Lightpad, made from scratch:
//  • Camera: Arcade (the whole wall is the arena, lines turn at its edges), From above, Tilted, Chase
//  • Lines 1-3, Speed, Trail length, Wall height, Line thickness, Glow, Grid, Zoom, two colours
//  • Turn every 1-8 hits, Rate, Follow (BPM / kick), Kick sensitivity
// The trails are plain line segments worked out on the CPU; the shader finds the floor and the light walls per pixel.
#include "LPCommon.h"
#include <string>
#include <deque>
using namespace ffglex;

enum : FFUInt32 {
	P_CAM, P_LINES, P_SPEED, P_TRAIL, P_HEIGHT, P_THICK, P_GLOW, P_GRID, P_ZOOM, P_HUEA, P_HUEB, P_SAT,
	P_EVERY, P_RATE, P_FLASH, P_BG, P_TRIG, P_KSENS, P_COUNT, P_FFT = P_COUNT
};
static const int RIDERS = 3, SEGS = 24, TOTAL = RIDERS * SEGS;
static const float HALF = 30.f;                        // half the arena's height, in world units

class LPKickRider : public CFFGLPlugin
{
public:
	LPKickRider()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetOptionParamInfo( P_CAM, "Camera", 4, p[ P_CAM ] );
		const char* cams[] = { "Arcade (whole wall)", "From above", "Tilted", "Chase" };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_CAM, i, cams[ i ], (float)i );
		SetOptionParamInfo( P_LINES, "Lines", 3, p[ P_LINES ] );
		const char* nums[] = { "1", "2", "3" };
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_LINES, i, nums[ i ], (float)( i + 1 ) );
		SetParamInfof( P_SPEED, "Speed", FF_TYPE_STANDARD );
		SetParamInfof( P_TRAIL, "Trail length", FF_TYPE_STANDARD );
		SetParamInfof( P_HEIGHT, "Wall height", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Line thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Glow", FF_TYPE_STANDARD );
		SetParamInfof( P_GRID, "Grid", FF_TYPE_STANDARD );
		SetParamInfof( P_ZOOM, "Zoom", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEA, "Colour A", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEB, "Colour B", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_EVERY, "Turn on", 4, p[ P_EVERY ] );
		const char* ev[] = { "Every hit", "Every 2nd hit", "Every 4th hit", "Every 8th hit" }; const float evv[] = { 1.f, 2.f, 4.f, 8.f };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_EVERY, i, ev[ i ], evv[ i ] );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat", "2 bars" };
		const float rv[] = { .25f, .5f, 1.f, 2.f, 4.f, .125f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_FLASH, "Flash on hit", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		started = false;
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = std::min( clock.Tick(), .1f );
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); const lp::Trigger::Out tr = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ] );
		const float aspect = currentViewport.height > 0 ? (float)currentViewport.width / currentViewport.height : 1.f;
		const int cam = std::max( 0, std::min( 3, (int)( p[ P_CAM ] + .5f ) ) );
		arena = cam == 0; ax = HALF * aspect - 3.f; az = HALF - 3.f;
		if( !started || cam != lastCam || std::fabs( aspect - lastAspect ) > .01f ){ Restart( aspect ); lastCam = cam; lastAspect = aspect; started = true; }
		life = 25.f + p[ P_TRAIL ] * p[ P_TRAIL ] * 700.f;
		lines = std::max( 1, std::min( RIDERS, (int)( p[ P_LINES ] + .5f ) ) );
		if( (long long)tr.hit != lastHit )
		{
			lastHit = (long long)tr.hit; const int every = std::max( 1, (int)( p[ P_EVERY ] + .5f ) );
			if( ++count % every == 0 ) for( int i = 0; i < RIDERS; ++i ) Turn( i );
		}
		const float v = 6.f + p[ P_SPEED ] * p[ P_SPEED ] * 180.f;
		for( int i = 0; i < RIDERS; ++i ) Move( i, v * dt );

		// the camera
		const float zoom = std::pow( 2.f, ( .5f - p[ P_ZOOM ] ) * 2.f );   // > 1 = further out
		const Rider& r = rd[ 0 ]; const float q = 1.f - std::exp( -dt * 3.2f );
		cx += ( r.x - cx ) * q; cz += ( r.z - cz ) * q; yaw += ( r.d * 1.5707963f - yaw ) * ( 1.f - std::exp( -dt * 5.f ) );
		float C[ 3 ], F[ 3 ], tanF = .5f; const bool wide = aspect > 3.f;
		if( cam <= 1 )
		{
			const float h = HALF / tanF * ( cam == 0 ? 1.f : 1.4f * zoom );
			C[ 0 ] = cam ? cx : 0.f; C[ 1 ] = h; C[ 2 ] = cam ? cz : 0.f; F[ 0 ] = 0; F[ 1 ] = -1; F[ 2 ] = 0;
		}
		else if( cam == 2 )
		{
			C[ 0 ] = cx - 20.f * zoom; C[ 1 ] = 46.f * zoom; C[ 2 ] = cz + 46.f * zoom; F[ 0 ] = cx - C[ 0 ]; F[ 1 ] = -C[ 1 ]; F[ 2 ] = cz - C[ 2 ];
		}
		else
		{
			const float x = std::cos( yaw ), z = std::sin( yaw ); if( wide ) tanF = .32f;
			C[ 0 ] = r.x - x * 24.f * zoom; C[ 1 ] = ( wide ? 9.f : 12.f ) * zoom; C[ 2 ] = r.z - z * 24.f * zoom;
			F[ 0 ] = r.x + x * 24.f - C[ 0 ]; F[ 1 ] = 1.f - C[ 1 ]; F[ 2 ] = r.z + z * 24.f - C[ 2 ];
		}
		const float fl = std::sqrt( F[ 0 ] * F[ 0 ] + F[ 1 ] * F[ 1 ] + F[ 2 ] * F[ 2 ] ); for( float& f : F ) f /= fl;
		float R[ 3 ] = { 1, 0, 0 };                                // right = forward x up (straight down: x)
		if( cam > 1 ){ const float l = std::sqrt( F[ 0 ] * F[ 0 ] + F[ 2 ] * F[ 2 ] ); R[ 0 ] = -F[ 2 ] / l; R[ 2 ] = F[ 0 ] / l; }
		const float U[ 3 ] = { R[ 1 ] * F[ 2 ] - R[ 2 ] * F[ 1 ], R[ 2 ] * F[ 0 ] - R[ 0 ] * F[ 2 ], R[ 0 ] * F[ 1 ] - R[ 1 ] * F[ 0 ] };

		float S[ TOTAL * 4 ] = {}, A[ TOTAL * 3 ] = {}, H[ RIDERS * 3 ] = {}; int n = 0;
		for( int i = 0; i < lines; ++i )
		{
			for( const Seg& s : rd[ i ].segs )
			{
				if( rd[ i ].dist - s.b > life ) continue;
				S[ n * 4 ] = s.x; S[ n * 4 + 1 ] = s.z; S[ n * 4 + 2 ] = s.x2; S[ n * 4 + 3 ] = s.z2;
				A[ n * 3 ] = 1.f - ( rd[ i ].dist - s.a ) / life; A[ n * 3 + 1 ] = 1.f - ( rd[ i ].dist - s.b ) / life; A[ n * 3 + 2 ] = (float)i; ++n;
			}
			H[ i * 3 ] = rd[ i ].x; H[ i * 3 + 1 ] = rd[ i ].z; H[ i * 3 + 2 ] = (float)i;
		}
		ScopedShaderBinding sb( sh.GetGLID() );
		glUniform4fv( sh.FindUniform( "S" ), TOTAL, S ); glUniform3fv( sh.FindUniform( "A" ), TOTAL, A ); glUniform3fv( sh.FindUniform( "H" ), RIDERS, H );
		sh.Set( "N", n ); sh.Set( "NH", lines );
		sh.Set( "C", C[ 0 ], C[ 1 ], C[ 2 ] ); sh.Set( "F", F[ 0 ], F[ 1 ], F[ 2 ] ); sh.Set( "R", R[ 0 ], R[ 1 ], R[ 2 ] ); sh.Set( "U", U[ 0 ], U[ 1 ], U[ 2 ] );
		sh.Set( "Lens", tanF * aspect, tanF );
		sh.Set( "Wall", p[ P_HEIGHT ] * 9.f ); sh.Set( "Thick", .12f + p[ P_THICK ] * p[ P_THICK ] * 2.4f ); sh.Set( "Glow", p[ P_GLOW ] );
		sh.Set( "Grid", p[ P_GRID ] ); sh.Set( "HueA", p[ P_HUEA ] ); sh.Set( "HueB", p[ P_HUEB ] ); sh.Set( "Sat", p[ P_SAT ] );
		sh.Set( "Hit", std::exp( -tr.since * 6.f ) * p[ P_FLASH ] ); sh.Set( "Bg", p[ P_BG ] );
		sh.Set( "Mid", arena ? 0.f : cx, arena ? 0.f : cz ); sh.Set( "Far", arena ? 1e5f : 130.f );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	struct Seg { float x, z, x2, z2; double a, b; };
	struct Rider { float x = 0, z = 0; int d = 0; double dist = 0; std::deque< Seg > segs; };
	float p[ P_COUNT ] = { 0.f, 2.f, .45f, .6f, .3f, .35f, .5f, .4f, .5f, .52f, .07f, .9f,  1.f, 1.f, .5f, 0.f, 0.f, .5f };
	Rider rd[ RIDERS ]; bool started = false, arena = true; int lastCam = -1, lines = 2; float lastAspect = 0, ax = 100, az = 27, life = 300;
	float cx = 0, cz = 0, yaw = 0; long long lastHit = -1, count = 0; lp::Rng rng;
	static void Dir( int d, float& dx, float& dz ){ d &= 3; dx = d == 0 ? 1.f : d == 2 ? -1.f : 0.f; dz = d == 1 ? 1.f : d == 3 ? -1.f : 0.f; }
	void Begin( Rider& r ){ r.segs.push_back( { r.x, r.z, r.x, r.z, r.dist, r.dist } ); while( (int)r.segs.size() > SEGS ) r.segs.pop_front(); }
	void Restart( float aspect )
	{
		for( int i = 0; i < RIDERS; ++i )
		{
			Rider& r = rd[ i ]; r.segs.clear(); r.dist = 0; r.d = i == 1 ? 2 : 0;
			r.x = arena ? ( i == 1 ? .6f : i == 2 ? -.1f : -.6f ) * HALF * aspect : i * 6.f; r.z = arena ? ( i - 1 ) * 12.f : i * 12.f; Begin( r );
		}
		cx = rd[ 0 ].x; cz = rd[ 0 ].z; yaw = 0;
	}
	// how much free floor there is ahead in direction d
	float Room( int i, int d )
	{
		const Rider& r = rd[ i ]; float dx, dz; Dir( d, dx, dz ); float best = 90.f;
		for( int k = 0; k < lines; ++k ) for( const Seg& s : rd[ k ].segs )
		{
			if( &s == &r.segs.back() || rd[ k ].dist - s.b > life * .7f ) continue;
			const float lo = ( dx != 0.f ? std::min( s.z, s.z2 ) : std::min( s.x, s.x2 ) ) - 2.f, hi = ( dx != 0.f ? std::max( s.z, s.z2 ) : std::max( s.x, s.x2 ) ) + 2.f, me = dx != 0.f ? r.z : r.x;
			if( me < lo || me > hi ) continue;
			const float t = dx != 0.f ? std::min( ( s.x - r.x ) * dx, ( s.x2 - r.x ) * dx ) : std::min( ( s.z - r.z ) * dz, ( s.z2 - r.z ) * dz );
			if( t > .5f ) best = std::min( best, t );
		}
		float v = best + rng() * 40.f;
		if( arena )
		{
			const float edge = dx > 0 ? ax - r.x : dx < 0 ? r.x + ax : dz > 0 ? az - r.z : r.z + az;
			v = std::min( v, edge * 1.5f ) + ( dx != 0.f ? edge * .15f : 0.f );        // stay inside, and use the wall's whole width
			if( edge < 4.f ) v = edge - 1000.f;
		}
		else if( i ) v += ( ( rd[ 0 ].x - r.x ) * dx + ( rd[ 0 ].z - r.z ) * dz ) * 1.2f;   // the others stay near the first one
		return v;
	}
	void Turn( int i )
	{
		Rider& r = rd[ i ]; if( r.dist - r.segs.back().a < 1.5 ) return;
		const float a = Room( i, r.d + 1 ), b = Room( i, r.d + 3 ); r.d += a > b ? 1 : -1; Begin( r );
	}
	void Move( int i, float left )
	{
		Rider& r = rd[ i ];
		for( int guard = 0; guard < 8 && left > 0.f; ++guard )
		{
			float dx, dz; Dir( r.d, dx, dz ); float go = left; bool edge = false;
			if( arena )
			{
				const float e = std::max( 0.f, dx > 0 ? ax - r.x : dx < 0 ? r.x + ax : dz > 0 ? az - r.z : r.z + az );
				if( e < go ){ go = e; edge = true; }
			}
			r.x += dx * go; r.z += dz * go; r.dist += go; Seg& s = r.segs.back(); s.x2 = r.x; s.z2 = r.z; s.b = r.dist; left -= go;
			if( !edge ) break;
			const float a = Room( i, r.d + 1 ), b = Room( i, r.d + 3 ); r.d += a > b ? 1 : -1; Begin( r );   // the edge of the arena: turn by itself
		}
	}
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig; FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPKickRider::FS = std::string( R"(#version 410 core
uniform vec4 S[72]; uniform vec3 A[72], H[3]; uniform int N, NH;   // segments (x, z, x2, z2), their light at both ends + line number, the heads
uniform vec3 C, F, R, U; uniform vec2 Lens, Mid;
uniform float Wall, Thick, Glow, Grid, HueA, HueB, Sat, Hit, Bg, Far;
in vec2 uv; out vec4 fragColor;
vec3 hue(float h){ vec3 c = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), c, Sat); }
vec3 tint(float i){ return i < .5 ? hue(HueA) : i < 1.5 ? hue(HueB) : vec3(1.); }
float grid(vec2 q, float s, float w){ vec2 p = q / s, fw = max(fwidth(p), vec2(1e-5)), f = abs(fract(p - .5) - .5) / fw;
  return (1. - clamp(min(f.x, f.y) / w, 0., 1.)) * clamp(1. - max(fw.x, fw.y) * 1.8, 0., 1.); }
void main(){
  vec2 s = (uv * 2. - 1.) * Lens; vec3 d = normalize(F + R * s.x + U * s.y);
  bool floorHit = d.y < -1e-3; float t = floorHit ? -C.y / d.y : 1e4; vec2 q = (C + d * t).xz;
  float g = grid(q, 6., 1.2) * .22 + grid(q, 30., 1.7) * .3;       // outside the branch: it uses derivatives
  float px = max(t * Lens.y * .006, .02);
  vec3 col = vec3(0.);
  if(floorHit) col += hue(HueA) * g * Grid * (1. + Hit * 2.) * exp(-length(q - Mid) / Far);
  vec3 lit[3] = vec3[3](vec3(0.), vec3(0.), vec3(0.));             // x core, y glow, z light wall – the strongest per line, so corners don't burn out
  for(int i = 0; i < N; i++){
    vec4 e = S[i]; vec2 a = e.xy, b = e.zw - e.xy; float L = max(length(b), 1e-3); int k = int(A[i].z + .5);
    if(floorHit){
      float h = clamp(dot(q - a, b) / (L * L), 0., 1.), r = length(q - a - b * h), f = clamp(mix(A[i].x, A[i].y, h), 0., 1.);
      lit[k].x = max(lit[k].x, (1. - smoothstep(Thick, Thick + px + .08, r)) * sqrt(f));
      lit[k].y = max(lit[k].y, exp(-r / (.5 + Thick + Glow * 2.2)) * f);
    }
    if(Wall > .05){                                                // a wall of light standing on the line
      bool ax = abs(b.x) > abs(b.y); float den = ax ? d.z : d.x;
      if(abs(den) > 1e-4){
        float w = ((ax ? a.y : a.x) - (ax ? C.z : C.x)) / den;
        if(w > 0.){
          vec3 p = C + d * w; float h = (ax ? (p.x - a.x) / b.x : (p.z - a.y) / b.y);
          if(h >= 0. && h <= 1. && p.y >= 0. && p.y <= Wall){
            float f = clamp(mix(A[i].x, A[i].y, h), 0., 1.), y = p.y / Wall;
            lit[k].z = max(lit[k].z, (.16 + .22 * y + smoothstep(.86, .97, y) * .9) * f);
          }
        }
      }
    }
  }
  for(int k = 0; k < NH; k++){
    vec3 c = tint(float(k)), l = lit[k];
    col += c * (l.y * Glow * (.9 + Hit) + l.z) + mix(c, vec3(1.), .45) * l.x;
    if(floorHit){ float r = length(q - H[k].xy); col += (c * exp(-r * r / (6. + Glow * 14.)) * (.5 + Glow + Hit) + vec3(exp(-r * r / (.25 + Thick * Thick * 2.)))); }
  }
  col = 1. - exp(-col * 1.5);
  fragColor = Bg > .5 ? vec4(col, max(col.r, max(col.g, col.b))) : vec4(col, 1.);
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPKickRider >, "LPKR", "LP Kick Rider", 2, 1, 1, 0, FF_SOURCE,
	"Arcade light trails that race straight ahead and snap 90 degrees on every beat or kick", "Lightpad by Ignition House" );
