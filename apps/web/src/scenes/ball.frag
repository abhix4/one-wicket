// Flat screen-printed colours in display RGB. Only the cut edges are softened.
varying vec3 local;
varying vec3 facing;
uniform sampler2D ink;
uniform mat3 rest;
uniform vec2 center;
uniform float angle;
uniform float highlight;
uniform vec3 face;
uniform vec3 edge;
const vec3 outline = vec3(0.044, 0.176, 0.192);
const vec3 paper = vec3(1., .979, .897);

float cut(float d) {
  float aa = max(fwidth(d) * .55, .0001);
  return smoothstep(-aa, aa, d);
}

void main() {
  vec3 sphere = normalize(facing);
  vec3 color;
  #ifdef THREAD
    if (sphere.z < .3) discard;
    color = paper;
  #else
    float crescent = cut(length(sphere.xy + vec2(.125,-.18)) - .99);
    color = mix(face, edge, crescent);
    vec2 spot = mat2(.985,-.174,.174,.985) * (sphere.xy - vec2(highlight,.775));
    float dab = length(spot / vec2(.14,.045));
    color = mix(color, vec3(1.,.592,.565), 1. - cut(dab - 1.));

    float seam = abs(normalize(local).y);
    color = mix(color, paper, 1. - cut(seam - .026));

    // Project the flat artwork in its rest pose once. As the ball rolls,
    // only the front hemisphere carries a digit.
    vec3 p = normalize(rest * local);
    vec2 q = mat2(cos(angle),-sin(angle),sin(angle),cos(angle)) * (p.xy - center);
    float paint = texture2D(ink, q * .5 + .5).a * step(0.,p.z);
    color = mix(color, paper, smoothstep(.23, .77, paint));
  #endif
  color = mix(outline, color, cut(sphere.z - .28));
  gl_FragColor = vec4(color,1.);
}
