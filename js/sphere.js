// Turns places into points on the drawn globe and back. Matches COBE's own projection.
const DEG = Math.PI / 180;

/** `reach` is the drawn radius, where 1 is half the box. Gives shares of the box, and whether the place faces the viewer. */
export function toScreen([lat, lon], { phi, theta }, reach) {
  const a = lat * DEG, b = lon * DEG - Math.PI;
  const p = [-Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
  const x = Math.cos(phi) * p[0] + Math.sin(phi) * p[2];
  const z = Math.cos(phi) * p[2] - Math.sin(phi) * p[0];
  return { x: (x * reach + 1) / 2, y: (1 - (Math.cos(theta) * p[1] - Math.sin(theta) * z) * reach) / 2, front: Math.sin(theta) * p[1] + Math.cos(theta) * z > 0.02 };
}

/** The place under a point, or null outside the globe. */
export function toPlace({ x, y }, { phi, theta }, reach) {
  const across = (2 * x - 1) / reach, up = (1 - 2 * y) / reach;
  const rest = 1 - across * across - up * up;
  if (rest < 0) return null;
  const near = Math.sqrt(rest);
  const height = Math.cos(theta) * up + Math.sin(theta) * near;
  const depth = Math.cos(theta) * near - Math.sin(theta) * up;
  const px = Math.cos(phi) * across - Math.sin(phi) * depth;
  const pz = Math.sin(phi) * across + Math.cos(phi) * depth;
  const lon = Math.atan2(pz, -px) / DEG + 180;
  return [Math.asin(Math.min(1, Math.max(-1, height))) / DEG, lon > 180 ? lon - 360 : lon];
}
