// Tiny vector and quaternion helpers, so the physics module needs no three.js. A quaternion is {x,y,z,w}, a vector {x,y,z}.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const qMul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w });
export const qConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
export const qRot = (q, v) => {            // rotate v by q
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx };
};
export const qAxisAngle = (ax, ay, az, a) => { const s = Math.sin(a / 2), l = Math.hypot(ax, ay, az) || 1; return { x: ax / l * s, y: ay / l * s, z: az / l * s, w: Math.cos(a / 2) }; };
export const Q_ID = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
// the y row of the rotation matrix of q: how local x, y, z lie against world up
export const upRow = (q) => ({ x: 2 * (q.x * q.y + q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z - q.w * q.x) });
export const len = (v) => Math.hypot(v.x, v.y, v.z);
