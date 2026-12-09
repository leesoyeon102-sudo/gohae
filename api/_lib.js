'use strict';
/* 모든 api 함수가 같이 쓰는 도구들.
   파일 이름이 _ 로 시작하면 Vercel 이 주소로 공개하지 않습니다. */
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEA_SIZE = 4;          // 바다에 떠 있는 병 수
const REPORT_HIDE_AT = 3;    // 서로 다른 몇 명이 신고하면 자동 숨김

let _db;
function db() {
  if (!_db) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE 환경변수가 없습니다');
    _db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return _db;
}

/* 브라우저가 보낸 무작위 열쇠를 한 번 더 섞어서(해시) 익명 번호로 씁니다. 열쇠 원본은 저장하지 않습니다. */
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function userId(req) {
  const t = req.headers['x-token'];
  if (typeof t !== 'string' || !/^[a-f0-9]{48,128}$/.test(t)) return null;
  return sha('gohae-user:' + t);
}

function send(res, status, obj) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(obj);
}
function fail(res, status, code, message) { send(res, status, { error: code, message }); }
function bodyOf(req) { return (req.body && typeof req.body === 'object') ? req.body : {}; }
const ms = (iso) => Date.parse(iso);

/* 사용자용 함수 틀: 방식(GET/POST) 확인 → 익명 번호 확인 → 실행 → 예상 못한 오류는 다정한 문구로 */
function handler(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) return fail(res, 405, 'method', '잘못된 요청이에요.');
      const uid = userId(req);
      if (!uid) return fail(res, 401, 'token', '잠시 문제가 생겼어요. 새로고침 해 주세요.');
      await fn(req, res, uid);
    } catch (e) {
      console.error(e);
      fail(res, 500, 'server', '지금은 바다가 조금 불안정해요. 잠시 뒤 다시 시도해 주세요.');
    }
  };
}

module.exports = { db, sha, userId, send, fail, bodyOf, ms, handler, UUID_RE, SEA_SIZE, REPORT_HIDE_AT };
