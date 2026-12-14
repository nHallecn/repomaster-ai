import { createHash, createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

export const SESSION_SECONDS = 8 * 60 * 60;
const digest = value => createHash('sha256').update(value).digest();
const equal = (a,b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(digest(a),digest(b));
export function configured(env) {
  return typeof env.APP_PASSWORD === 'string' && env.APP_PASSWORD.length >= 24;
}
const sign = (env, purpose, data) => createHmac('sha256', env.APP_PASSWORD).update(purpose+'\0'+data).digest('base64url');
export function login(password, env, now = Date.now()) {
  if (!configured(env) || typeof password !== 'string' || password.length > 512 || !equal(password,env.APP_PASSWORD)) return null;
  const payload = `${Math.floor(now/1000)+SESSION_SECONDS}.${randomBytes(18).toString('base64url')}`;
  return payload+'.'+sign(env,'session',payload);
}
export function sessionValid(token,env,now=Date.now()) {
  if (!configured(env) || typeof token !== 'string' || token.length > 256) return false;
  const [expires,nonce,signature,...extra] = token.split('.');
  return !extra.length && /^\d{1,12}$/.test(expires) && /^[\w-]{24}$/.test(nonce||'') &&
    Number(expires)>Math.floor(now/1000) && Number(expires)<=Math.floor(now/1000)+SESSION_SECONDS &&
    equal(signature,sign(env,'session',expires+'.'+nonce));
}
export function stamp(project, token, env) {
  return sign(env,'project',token+'\0'+JSON.stringify(project));
}
export function verifyProject(project, proof, token, env) {
  return typeof proof==='string' && equal(proof,stamp(project,token,env));
}
export function cookie(token,secure=true) {
  return `rm_session=${token||''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token?SESSION_SECONDS:0}${secure?'; Secure':''}`;
}
export function readSession(request) {
  return (request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('rm_session='))?.slice(11)||'';
}
