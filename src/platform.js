'use strict';

/** Render / Railway / Fly / Heroku style hosts — must bind 0.0.0.0 */
function isCloudPaaS() {
  return !!(
    process.env.RENDER
    || process.env.RENDER_EXTERNAL_HOSTNAME
    || process.env.RENDER_EXTERNAL_URL
    || process.env.RAILWAY_ENVIRONMENT
    || process.env.FLY_APP_NAME
    || process.env.DYNO
  );
}

function isProduction() {
  return process.env.NODE_ENV === 'production' || isCloudPaaS();
}

/** Explicit LISTEN_HOST wins; cloud → 0.0.0.0; local production behind proxy → 127.0.0.1 */
function listenHost() {
  if (process.env.LISTEN_HOST) return process.env.LISTEN_HOST;
  if (isCloudPaaS()) return '0.0.0.0';
  return isProduction() ? '127.0.0.1' : '0.0.0.0';
}

function useSecureCookies() {
  if (process.env.SECURE_COOKIE === '1') return true;
  if (process.env.SECURE_COOKIE === '0') return false;
  if (isProduction()) return true;
  const url = process.env.RENDER_EXTERNAL_URL || '';
  return /^https:/i.test(url);
}

function mysqlSslOption() {
  // Opt-in: many managed MySQL hosts need TLS — set MYSQL_SSL=1 on Render
  if (process.env.MYSQL_SSL === '1' || process.env.MYSQL_SSL === 'required') {
    return { rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== '0' };
  }
  return undefined;
}

function shouldEnsureAdminsOnStart() {
  if (process.env.ENSURE_ADMINS_ON_START === '0') return false;
  if (process.env.ENSURE_ADMINS_ON_START === '1') return true;
  // On Render, auto-seed the two fixed admins when passwords are configured
  return isCloudPaaS() && !!(process.env.ADMIN1_PASSWORD && process.env.ADMIN2_PASSWORD);
}

module.exports = {
  isCloudPaaS,
  isProduction,
  listenHost,
  useSecureCookies,
  mysqlSslOption,
  shouldEnsureAdminsOnStart,
};
