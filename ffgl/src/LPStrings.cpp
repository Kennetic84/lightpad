// LP Strings – thin glowing strings running through the whole room, behind the pillars and across the back wall.
//  • Form: Silk (a sheet that opens and closes), Mountains (close rows with jagged peaks, like the picture of a pulsar), Waves, Bundle, Diamonds, Rings
//  • Strings, Thickness, Glow, Wave height and Spread shape them; Travelling light lets the light wander along them
//  • Mountains are drawn by the music itself: every point of a row listens to its own tone, from bass in the middle to treble
//    at the sides. Silence = flat lines, soft music = low hills, loud music = high and jagged peaks
//  • Music: how much the sound lifts the strings. Beat wave: a soft wave that runs from the back wall and out on each hit
//  • Echo: the first string shows the sound right now, the ones behind it show it a moment later, so a hit travels back
//    through them. The movement is on springs: up fast, a little swing, a soft landing
//  • Speed: the middle of the knob stands still, below it runs one way and above it the other, fastest at the ends
//  • Middle focus: Mountains gather their peaks in the middle of the room and leave the sides nearly flat
//  • Variation (Mountains): the kind of music decides how they move. 0 = as always. Every kick lifts a new place, claps and
//    stabs lift narrow peaks further out, bass makes broad hills, hats make thin spikes, and a break without a kick
//    lets long calm waves roll through the whole room
//  • Bundle: a tight cord that opens on the bass; Kick sensitivity sets how strong the bass must be
//  • Colour A runs into Colour B from the first string to the last. Works as a picture or as a mask over another layer
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_FORM, P_COUNTS, P_THICK, P_WAVE, P_SPREAD, P_GLOW, P_HUEA, P_HUEB, P_SAT, P_CORE, P_SPEED, P_MUSIC, P_BEAT, P_LIGHT,
	P_BRIGHT, P_TRIG, P_RATE, P_KSENS, P_BG, P_ECHO, P_FOCUS, P_VARY, P_COUNT, P_FFT = P_COUNT };
static const int HITS = 6, NB = 96, HIST = 160, NF = 16, NW = NB + NF;   // a line of the memory: the bands, then what Variation has heard
static const float STEP = .025f;   // seconds between two lines of the sound's memory

class LPStrings : public CFFGLPlugin
{
public:
	LPStrings()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetOptionParamInfo( P_FORM, "Form", 6, p[ P_FORM ] );
		const char* fo[] = { "Silk", "Mountains", "Waves", "Bundle", "Diamonds", "Rings" };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_FORM, i, fo[ i ], (float)i );
		SetParamInfof( P_COUNTS, "Strings (1-64)", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_WAVE, "Wave height", FF_TYPE_STANDARD );
		SetParamInfof( P_SPREAD, "Spread", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Glow", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEA, "Colour A", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEB, "Colour B", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetParamInfof( P_CORE, "White core", FF_TYPE_STANDARD );
		SetParamInfof( P_SPEED, "Speed", FF_TYPE_STANDARD );
		SetParamInfof( P_MUSIC, "Music", FF_TYPE_STANDARD );
		SetParamInfof( P_BEAT, "Beat wave", FF_TYPE_STANDARD );
		SetParamInfof( P_LIGHT, "Travelling light", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" };
		const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetParamInfof( P_ECHO, "Echo", FF_TYPE_STANDARD );
		SetParamInfof( P_FOCUS, "Middle focus", FF_TYPE_STANDARD );
		SetParamInfof( P_VARY, "Variation", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
		for( float& a : age ) a = 100.f;
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !highSh.Compile( lp::VS, HFS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		glGenTextures( 1, &tex ); glBindTexture( GL_TEXTURE_2D, tex );
		glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR ); glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR );
		glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE ); glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_REPEAT );
		glTexImage2D( GL_TEXTURE_2D, 0, GL_R32F, NW, HIST, 0, GL_RED, GL_FLOAT, hist ); glBindTexture( GL_TEXTURE_2D, 0 );
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); highSh.FreeGLResources(); high.Release(); quad.Release(); if( tex ) glDeleteTextures( 1, &tex ); tex = 0; return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = clock.Tick();
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		ReadFFT();
		const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f, beats, b, fft, dt, p[ P_KSENS ] );
		bands.Update( fft, NB, dt, .02f, .22f ); Listen( dt ); Remember( dt );
		const float sp = p[ P_SPEED ] * 2.f - 1.f, way = std::fabs( sp ) < .02f ? 0.f : sp * std::fabs( sp ) * 6.1f;   // -6.1 .. 0 .. 6.1
		time += dt * way;
		const float run = .22f + 1.1f * std::sqrt( std::fabs( way ) / 3.06f );                       // how fast a beat wave travels: half the room per second = 1
		for( float& a : age ) a += dt * run;
		if( (long long)t.hit != lastHit ){ if( lastHit >= 0 && ( !trig.usingKick || bands.loud > .65f - .5f * p[ P_KSENS ] ) ){ age[ next ] = 0.f; next = ( next + 1 ) % HITS; } lastHit = (long long)t.hit; }
		// the number of strings glides, so turning the knob slides strings in instead of jumping
		const float want = 1.f + p[ P_COUNTS ] * p[ P_COUNTS ] * 63.f; count = count < 0 ? want : count + ( want - count ) * ( 1.f - std::exp( -dt / .15f ) );
		const auto values = [ & ]( FFGLShader& s )
		{
			s.Set( "Hist", 0 ); s.Set( "Loud", bands.loud ); s.Set( "Clock", (float)std::fmod( clock.t, 4096.0 ) ); s.Set( "Now", (float)head - 1.f + acc / STEP ); s.Set( "Echo", p[ P_ECHO ] * p[ P_ECHO ] * 3.6f / STEP );
			s.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
			s.Set( "Form", (int)( p[ P_FORM ] + .5f ) ); s.Set( "Cnt", count );
			s.Set( "Thick", .55f + p[ P_THICK ] * p[ P_THICK ] * 11.f ); s.Set( "WaveH", p[ P_WAVE ] ); s.Set( "Spread", p[ P_SPREAD ] );
			s.Set( "Glow", p[ P_GLOW ] ); s.Set( "HueA", p[ P_HUEA ] ); s.Set( "HueB", p[ P_HUEB ] ); s.Set( "Sat", p[ P_SAT ] ); s.Set( "Core", p[ P_CORE ] );
			s.Set( "T", (float)std::fmod( time, 6283.18530718 ) ); s.Set( "Music", p[ P_MUSIC ] ); s.Set( "Beat", p[ P_BEAT ] );
			s.Set( "Light", p[ P_LIGHT ] ); s.Set( "Focus", p[ P_FOCUS ] ); s.Set( "Vary", p[ P_VARY ] ); s.Set( "Need", .85f - .6f * p[ P_KSENS ] ); s.Set( "Bright", p[ P_BRIGHT ] * 1.4f ); s.Set( "Bg", p[ P_BG ] );
			glUniform1fv( s.FindUniform( "Age" ), HITS, age );
		};
		lp::TexUnits tu; tu.Bind( 0, tex );
		glPixelStorei( GL_UNPACK_ALIGNMENT, 4 ); glTexSubImage2D( GL_TEXTURE_2D, 0, 0, 0, NW, HIST, GL_RED, GL_FLOAT, hist );
		if( p[ P_FORM ] < 3.5f )
		{
			high.Ensure( std::max( 8, (int)currentViewport.width ), 64, GL_R32F );
			ScopedFBOBinding fb( high.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			glViewport( 0, 0, std::max( 8, (int)currentViewport.width ), 64 );
			ScopedShaderBinding sb( highSh.GetGLID() ); values( highSh ); quad.Draw();
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() ); values( sh );
		if( high.Tex() ) tu.Bind( 1, high.Tex() );
		sh.Set( "High", 1 );
		quad.Draw();

		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 1.f, .72f, .12f, .75f, .5f, .15f, 0.f, 0.f, 0.f, 1.f, .6f, .8f, 0.f, 0.f, .7f, 2.f, .25f, .5f, 0.f, .45f, .9f };
	float age[ HITS ]; int next = 0; long long lastHit = -1; double time = 0; float count = -1;
	std::vector< float > fft; lp::Trigger trig; lp::Bands bands;
	float pos[ NB ] = {}, vel[ NB ] = {}, hist[ NW * HIST ] = {}, acc = 0; int head = 0; GLuint tex = 0;   // the springs and what they have done lately
	FFGLShader sh, highSh; lp::Target high; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS, HFS;
	// ---- Variation: what kind of music is it, and where does the next hit land?
	struct Hill { float x = 0, w = .1f, to = 0, a = 0; };          // place (-1..1 through the room), width, height
	Hill hill[ 4 ]; int kickHill = 0, stabHill = 0; lp::Rng rng;   // 0-1 take turns on the kicks, 2-3 on claps, stabs and melody
	float was[ NB ] = {}, fluxAvg = 0, sinceStab = 10, sinceKick = 10, low = .5f, treble = .3f, calm = 0, lastX = 0, deepTop = 0;
	void Listen( float dt )
	{
		float flux = 0, lo = 0, hi = 0;
		for( int i = 0; i < NB; ++i ){ const float v = bands.v[ i ], d = v - was[ i ]; was[ i ] = v; if( i >= 30 && d > 0 ) flux += d; if( i < 22 ) lo += v / 22; if( i >= 58 ) hi += v / 38; }
		const float slow = 1.f - std::exp( -dt / 1.2f ), focus = p[ P_FOCUS ];
		low += ( std::min( 1.f, lo * 2.f ) - low ) * slow; treble += ( std::min( 1.f, hi * 2.6f ) - treble ) * slow;
		flux /= NB - 30; sinceStab += dt; sinceKick += dt;
		float deep = 0; { const int n = (int)fft.size(); for( int i = 1; i <= std::max( 2, n / 160 ) && i < n; ++i ) deep = std::max( deep, std::fabs( fft[ i ] ) ); }   // the very bottom, where only the kick is loud
		deepTop = std::max( deep, deepTop * std::exp( -dt / 25.f ) );
		if( trig.kick.quiet == 0.f && deep > deepTop * .4f && deep > bands.all * .2f && bands.loud > .15f )                                          // a kick: a broad hill, never where the last one was
		{
			const float reach = .5f - .24f * focus; float x = lastX; for( int k = 0; k < 8 && std::fabs( x - lastX ) < reach * .45f; ++k ) x = ( rng() * 2.f - 1.f ) * reach;
			lastX = x; kickHill ^= 1; hill[ kickHill ^ 1 ].to = 0; hill[ kickHill ] = { x, .05f + .13f * rng(), 1.f + .6f * rng(), hill[ kickHill ].a * .3f }; sinceKick = 0;
		}
		else if( sinceStab > .16f && flux > fluxAvg * 2.2f + .012f && sinceKick > .09f && bands.loud > .1f )   // something else hits: a narrow peak on either side
		{
			stabHill ^= 1; const float side = rng() < .5f ? -1.f : 1.f; hill[ 2 + stabHill ] = { side * ( .1f + rng() * ( .6f - .28f * focus ) ), .02f + .04f * rng(), .7f + .7f * rng(), hill[ 2 + stabHill ].a * .3f }; sinceStab = 0;
		}
		fluxAvg += ( flux - fluxAvg ) * ( 1.f - std::exp( -dt / .8f ) );
		for( int i = 0; i < 4; ++i )
		{
			Hill& h = hill[ i ]; h.to *= std::exp( -dt / ( i < 2 ? .42f : .22f ) ); h.a += ( h.to - h.a ) * ( 1.f - std::exp( -dt / ( h.to > h.a ? .035f : .09f ) ) );
		}
		calm += ( ( sinceKick > 1.6f ? 1.f : 0.f ) - calm ) * ( 1.f - std::exp( -dt / ( sinceKick > 1.6f ? 1.5f : .25f ) ) );   // a break comes slowly and ends at once
	}
	void Note( float* to ) const
	{
		for( int i = 0; i < 4; ++i ){ to[ 1 + i * 3 ] = hill[ i ].x; to[ 2 + i * 3 ] = hill[ i ].w; to[ 3 + i * 3 ] = hill[ i ].a; }
		to[ 13 ] = low; to[ 14 ] = treble; to[ 15 ] = calm; to[ 0 ] = pos[ NB - 1 ];                  // [0] sits beside the last band, so the bands never blend into the rest
	}
	// every band pulls a spring: it overshoots a little on the way up and swings to rest on the way down
	void Remember( float dt )
	{
		const int sub = std::max( 1, (int)std::ceil( dt / .004f ) ); const float h = dt / sub, w = 6.2831853f * 4.2f;
		for( int i = 0; i < NB; ++i ) for( int k = 0; k < sub; ++k )
		{
			vel[ i ] += ( w * w * ( bands.v[ i ] - pos[ i ] ) - 2.f * .48f * w * vel[ i ] ) * h;
			pos[ i ] = std::min( 1.35f, std::max( -.12f, pos[ i ] + vel[ i ] * h ) );
		}
		for( acc += dt; acc >= STEP; acc -= STEP ){ head = ( head + 1 ) % HIST; std::copy( pos, pos + NB, hist + head * NW ); Note( hist + head * NW + NB ); }
	}
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
};

// The height of every string (one row each) at every column of pixels, worked out once; the picture itself only looks it up.
const std::string LPStrings::HFS = std::string( R"(#version 410 core
uniform vec2 Res; uniform int Form; uniform float Cnt, Thick, WaveH, Spread, Glow, HueA, HueB, Sat, Core, T, Music, Beat, Light, Bright, Bg;
uniform float Age[6]; uniform sampler2D Hist; uniform float Now, Echo, Loud, Clock, Focus, Need, Vary;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_HUE + R"(
// the sound: f = 0 bass .. 1 treble, t = which string (further back = longer ago)
float sound(float f, float t){ return max(textureLod(Hist, vec2((clamp(f, 0., 1.) * 95. + .5) / 112., (Now - t * Echo + .5) / 160.), 0.).r, 0.); }
float lift(float t){ return mix(1., .08 + 1.3 * Loud * (sound(.02, t) * .6 + sound(.2, t) * .4), Music); }
// the waves running out from the back wall, one per hit
float beatWave(float u, float t){
  float r = abs(u), s = 0.;
  for(int k = 0; k < 6; k++){
    float a = Age[k]; if(a > 1.6) continue;
    float d = (r - a) * 4.2;
    s += exp(-d * d) * sin((r - a) * 21. + t * 1.3) * smoothstep(0., .15, a) * (1. - smoothstep(.8, 1.6, a));
  }
  return s * smoothstep(0., .16, r);
}
// height of string t (0..1) at u (-1..1 through the room), 0..1
float stringY(float t, float u){
  float up = lift(t), c = t - .5, bw = Beat * .34 * beatWave(u, t);
  if(Form == 0){
    float open = .5 + .5 * sin(u * 3.6 + T * .3); open *= sqrt(open);
    return .5 + c * (.06 + Spread * (.3 + 1.1 * open)) + WaveH * up * (.26 * sin(u * 4.2 + t * 1.8 - T * .4) + .1 * sin(u * 7.3 - t * 2.6 + T * .5)) + bw * .8;
  }
  if(Form == 2) return .5 + c * (.15 + Spread * 1.5) + WaveH * up * .2 * (sin(u * 8. + t * 5. - T * .6) + .5 * sin(u * 13. - t * 7. + T * .4)) + bw * .7;
  // a bundle: a tight cord that opens when the bass is strong enough, and closes again
  float k = smoothstep(Need - .22, Need + .22, sound(.03, t) * Loud), belly = .5 + .5 * sin(u * 5. - T * .35 + 1.2);
  return .5 + c * (.015 + Spread * mix(.4, 1.7 * k * (.3 + .7 * belly), Music)) + WaveH * .12 * mix(1., .25 + k, Music) * sin(u * 3. + t * .8 - T * .3) + bw * 1.3;
}
float heard(float k, float row){ return textureLod(Hist, vec2((96.5 + k) / 112., row), 0.).r; }   // Variation's notes
// one row of the mountains. Nothing is drawn beforehand: a point is lifted by its own tone, and only while that tone sounds.
// A row further back shows what the row in front of it showed a moment ago, so the music rolls back through the picture.
float mountain(float t, float u){
  float r = abs(u), s = t * 91.7, when = Clock - t * Echo * .025;
  // which tone this point hears: across the back wall the tones lie mixed, so bass, melody and hats each lift their own peaks; further out it is
  // mostly the lighter tones. The mix wanders slowly and shifts from row to row
  float mixed = smoothstep(.0, 1., vnoise(vec2(u * 9. + 20., Clock * .11 + t * 2.2))), f = mix(.62 * mixed, .12 + .8 * mixed, smoothstep(.2, .5, r)) + .05 * (vnoise(vec2(u * 21. + s, s * 2.3)) - .5);
  f = abs(f); float snd = (sound(f, t) * .3 + (sound(f + .025, t) + sound(f - .025, t)) * .22 + (sound(f + .055, t) + sound(f - .055, t)) * .13) * 1.25 * Loud, room = mix(.4 + .95 * exp(-pow(r / .17, 2.)), .035 + 1.3 * exp(-pow(r / .27, 2.4)), Focus);
  // every point has its own moment: these change several times a second and are different for each place
  float a = vnoise(vec2(u * 17. + s * .4, when * 3.1)), b = vnoise(vec2(u * 41. - s, when * 5.3 + 40.)), c = vnoise(vec2(u * 96. + s * 2., when * 8.7 + 90.));
  float up = snd * (.12 + 1.25 * a * a + .75 * a * b) + snd * snd * (.95 * (c - .35) * (.35 + a) + .5 * b * c);      // louder = more jagged, not only higher
  float drift = vnoise(vec2(u * 15. + s, s * 3.1 + T * .3)); drift *= drift * room;                                      // Music at 0: calm hills that move by themselves
  if(Vary > 0.){
    // what was heard when this row was in front
    float row = (Now - t * Echo + .5) / 160., low = heard(13., row), high = heard(14., row), calm = heard(15., row), hills = 0., sharp = 0.;
    for(int k = 0; k < 4; k++){ float n = float(k) * 3., q = (u - heard(1. + n, row)) / max(heard(2. + n, row), .015), h = heard(3. + n, row) * exp(-q * q); if(k < 2) hills += h; else sharp += h; }
    float broad = vnoise(vec2(u * 11. + s * .15, when * 1.6 + 7.)); broad *= broad;
    // bass alone: round hills. Hats: thin spikes on top. Between them: the jagged ridge
    float skin = (.05 + .5 * smoothstep(.12, .45, high)) * (.12 + 1.1 * a * a + .6 * a * b) + .7 * low * broad;
    float spike = high * high * snd * pow(max(vnoise(vec2(u * 62. + s * 5., when * 6.)) * 1.25 - .25, 0.), 3.) * 3.4 * (1. - r * r) * mix(1., exp(-r * r * 7.), Focus * .7);
    float body = (hills * (.55 + .6 * low + .25 * a) + sharp * (.55 + .8 * c)) * (.25 + .75 * Loud);
    float roll = smoothstep(.3, .9, vnoise(vec2(u * 3.3 + Clock * .22 + t * .9, 3. + t * 1.4 + Clock * .07))) * (1. - r * r) * (.3 + .7 * Loud) * (.75 + .25 * lift(t)) * smoothstep(.02, .2, Loud);
    float kind = mix(snd * skin * room * .8 + body * (.55 + .45 * exp(-r * r * 5.)) + spike, roll * .8 + snd * room * .05 * a, calm);
    up = mix(up * room, kind, Vary); room = mix(room, 1., Vary); up /= max(room, .001);
  }
  return .02 + t * (.2 + Spread * .9) + .006 * vnoise(vec2(u * 30. + s, Clock * .35 + s)) + WaveH * .4 * mix(drift, max(up, 0.) * room, 1. - (1. - Music) * (1. - Music)) + Beat * .14 * max(beatWave(u, 0.), 0.);
}
void main(){
  int i = int(gl_FragCoord.y); float last = max(Cnt - 1., 1.), u = (uv.x - .5) * 2., t = ceil(Cnt - .001) < 2. ? (Form == 1 ? 0. : .5) : float(i) / last;
  fragColor = vec4(Form == 1 ? mountain(t, u) : stringY(t, u), 0., 0., 1.);
}
)";

// All times are multiplied by whole tenths, so the picture runs on smoothly when the clock starts over.
const std::string LPStrings::FS = std::string( R"(#version 410 core
uniform vec2 Res; uniform int Form; uniform float Cnt, Thick, WaveH, Spread, Glow, HueA, HueB, Sat, Core, T, Music, Beat, Light, Bright, Bg;
uniform float Age[6]; uniform sampler2D Hist, High; uniform float Now, Echo, Loud, Clock;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + lp::GLSL_HUE + R"(
// the sound: f = 0 bass .. 1 treble, t = which string (further back = longer ago)
float sound(float f, float t){ return max(textureLod(Hist, vec2((clamp(f, 0., 1.) * 95. + .5) / 112., (Now - t * Echo + .5) / 160.), 0.).r, 0.); }
float lift(float t){ return mix(1., .08 + 1.3 * Loud * (sound(.02, t) * .6 + sound(.2, t) * .4), Music); }
// the waves running out from the back wall, one per hit
float beatWave(float u, float t){
  float r = abs(u), s = 0.;
  for(int k = 0; k < 6; k++){
    float a = Age[k]; if(a > 1.6) continue;
    float d = (r - a) * 4.2;
    s += exp(-d * d) * sin((r - a) * 21. + t * 1.3) * smoothstep(0., .15, a) * (1. - smoothstep(.8, 1.6, a));
  }
  return s * smoothstep(0., .16, r);
}
void main(){
  float px = Res.y / 216., u = (uv.x - .5) * 2., asp = Res.x / Res.y, w = Thick * px, gl = (2. + Glow * 12.) * px, y = uv.y * Res.y;
  vec3 col = vec3(0.);
  int n = int(ceil(Cnt - .001)); float last = max(Cnt - 1., 1.), vis = 1.;
  if(Form >= 4){                                                    // diamonds and rings growing out from the back wall
    vec2 q = (uv - .5) * vec2(asp, 1.);
    float base = Form == 4 ? abs(q.x) + abs(q.y) : length(q);
    float wob = WaveH * lift(0.) * .1 * sin(q.x * 3. - T * .4 + q.y * 2.) + Beat * .12 * beatWave(base / (asp * .5), 0.);
    float sp = asp * .5 / Cnt * (.4 + 1.2 * Spread), f = (base + wob) / sp - T * .1, g = length(vec2(dFdx(base + wob), dFdy(base + wob))) * Res.y;
    float d = abs(fract(f) - .5) * sp * Res.y / clamp(g, .7, 3.), t = clamp(base / (asp * .5), 0., 1.);
    float l = exp(-d * d / (w * w)), go = exp(-d / gl) * Glow * .4, li = mix(1., .12 + 1.1 * pow(.5 + .5 * sin(q.x * 2.5 + q.y * 4. - T * .7), 2.), Light) * mix(1., .3 + 1.1 * sound(t * .8, t), Music);
    vec3 c = twoHues(HueA, HueB, Sat, t);
    col = (mix(c, vec3(1.), Core * l) * l + c * go) * li;
  } else { int W = textureSize(High, 0).x, X = clamp(int(uv.x * float(W)), 0, W - 1); for(int i = 0; i < n; i++){
    float on = clamp(Cnt - float(i), 0., 1.), t = Form == 1 ? float(i) / max(last, 1.) : (n < 2 ? .5 : float(i) / last);
    float y0 = texelFetch(High, ivec2(X, i), 0).r * Res.y;
    float s = (texelFetch(High, ivec2(min(X + 1, W - 1), i), 0).r - texelFetch(High, ivec2(max(X - 1, 0), i), 0).r) * Res.y * .5, d = abs(y - y0) / sqrt(1. + s * s);
    float l = exp(-d * d / (w * w)), go = exp(-d / gl) * Glow * .4;
    float li = mix(1., .12 + 1.1 * pow(.5 + .5 * sin(u * 5. + t * 5. - T * .7), 2.), Light);
    if(Form == 1) li *= 1. - .35 * t;                                // further back = weaker
    vec3 c = twoHues(HueA, HueB, Sat, t);
    col += (mix(c, vec3(1.), Core * l) * l + c * go) * li * on * vis;
    if(Form == 1) vis *= mix(1., smoothstep(-w, w * .5 + px, y - y0), on);   // a mountain hides what is behind it
    if(vis < .002) break;
  } }
  col = 1. - exp(-col * Bright * 1.5);
  fragColor = Bg > .5 ? vec4(col, max(col.r, max(col.g, col.b))) : vec4(col, 1.);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPStrings >, "LPSG", "LP Strings", 2, 1, 1, 0, FF_SOURCE,
	"Thin glowing strings running through the whole room, moved by the music", "Lightpad by Ignition House" );
