// Flat screen-printed colours in display RGB. Only the cut edges are softened.
varying vec3 local;
varying vec3 facing;
uniform sampler2D ink;
uniform mat3 rest;
uniform vec2 center;
uniform float angle;
uniform vec3 face;
uniform vec3 edge;
uniform vec3 numeral;
const vec3 outline = vec3(0.044, 0.176, 0.192);
const vec3 paper = vec3(1., .979, .897);

float cut(float d) {
  float aa = max(fwidth(d) * .55, .0001);
  return smoothstep(-aa, aa, d);
}

void main() {
  vec3 sphere = normalize(facing);
  vec3 p = normalize(rest * local);
  // All six balls have the same back while the two picks are locked.
  float front = cut(p.z);
  vec3 base = mix(vec3(.86,.89,.94), face, front);
  vec3 shade = mix(vec3(.57,.68,.79), edge, front);
  vec3 color;
  #ifdef THREAD
    if (sphere.z < .32) discard;
    color = paper;
  #else
    float crescent = cut(length(sphere.xy + vec2(.125,-.18)) - .99);
    color = mix(base, shade, crescent);
    // A broad band of ink, flanked by two rows of cream stitches.
    float seam = abs(normalize(local).y);
    color = mix(color, shade, 1. - cut(seam - .144));
    color = mix(color, outline, 1. - cut(seam - .022));

    // Project the print once in the resting pose so it rotates with the ball.
    vec3 pole = vec3(center,sqrt(1. - dot(center,center)));
    vec3 right = normalize(cross(vec3(0.,1.,0.),pole));
    vec3 up = cross(pole,right);
    vec2 q = vec2(dot(p,right),dot(p,up));
    q = mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q;
    vec2 stamp = q/(.75 + .25*dot(p,pole))*.74 + .5;
    float paint = texture2D(ink,stamp).r * step(.3,dot(p,pole));
    color = mix(color, numeral, paint);
  #endif
  color = mix(outline, color, cut(sphere.z - .225));
  gl_FragColor = vec4(color,1.);
}
