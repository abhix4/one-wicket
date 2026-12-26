varying vec3 local;
varying vec3 facing;
void main() {
  local = position;
  facing = normalMatrix * position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
