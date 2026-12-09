'use strict';
/* 운영자 전용. 헤더 x-admin-password 가 환경변수 ADMIN_PASSWORD 와 같아야 합니다.
   GET  /api/admin  : 신고·숨김 목록과 운영자 병 목록
   POST /api/admin  : { action: 'hide'|'unhide'|'delete', target: 'bottle'|'comment', id }
                      { action: 'create_official', text } */
const crypto = require('crypto');
const { db, sha, send, fail, bodyOf, ms, UUID_RE } = require('./_lib');
const rules = require('../rules.js');

function authed(req) {
  const pw = process.env.ADMIN_PASSWORD;
  const got = req.headers['x-admin-password'];
  if (!pw || pw.length < 8 || typeof got !== 'string') return false;
  const a = crypto.createHash('sha256').update(pw).digest();
  const b = crypto.createHash('sha256').update(got).digest();
  return crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  try {
    if (!process.env.ADMIN_PASSWORD) return fail(res, 503, 'noadmin', '운영자 비밀번호(ADMIN_PASSWORD)가 설정되지 않았어요.');
    if (!authed(req)) { await new Promise(r => setTimeout(r, 600)); return fail(res, 401, 'auth', '비밀번호가 맞지 않아요.'); }

    if (req.method === 'GET') {
      const rep = await db().from('reports').select('target_type, target_id').limit(2000);
      if (rep.error) throw rep.error;
      const counts = { bottle: {}, comment: {} };
      rep.data.forEach(r => { counts[r.target_type][r.target_id] = (counts[r.target_type][r.target_id] || 0) + 1; });
      const bIds = Object.keys(counts.bottle), cIds = Object.keys(counts.comment);

      const bq = await db().from('bottles').select('id, body, created_at, arrived_count, hidden, official').order('created_at', { ascending: false }).limit(300);
      if (bq.error) throw bq.error;
      const bottles = bq.data.filter(b => b.hidden || b.official || bIds.includes(b.id));

      let comments = [];
      const cq = await db().from('comments').select('id, bottle_id, body, created_at, hidden').order('created_at', { ascending: false }).limit(500);
      if (cq.error) throw cq.error;
      comments = cq.data.filter(c => c.hidden || cIds.includes(c.id));

      return send(res, 200, {
        bottles: bottles.map(b => ({ id: b.id, text: b.body, at: ms(b.created_at), arrived: b.arrived_count, hidden: b.hidden, official: b.official, reports: counts.bottle[b.id] || 0 })),
        comments: comments.map(c => ({ id: c.id, bottleId: c.bottle_id, text: c.body, at: ms(c.created_at), hidden: c.hidden, reports: counts.comment[c.id] || 0 })),
        totals: { bottles: (await db().from('bottles').select('id', { head: true, count: 'exact' })).count, reports: rep.data.length }
      });
    }

    if (req.method === 'POST') {
      const b = bodyOf(req);
      if (b.action === 'create_official') {
        const text = String(b.text || '').trim();
        if (!text || text.length > 300) return fail(res, 400, 'bad', '글은 1~300자로 적어 주세요.');
        const ins = await db().from('bottles').insert({ owner: 'official', body: text, body_hash: sha('gohae-body:' + rules.normalize(text)), official: true }).select('id').single();
        if (ins.error) throw ins.error;
        return send(res, 200, { ok: true, id: ins.data.id });
      }
      if (!['hide', 'unhide', 'delete'].includes(b.action) || !['bottle', 'comment'].includes(b.target) || !UUID_RE.test(String(b.id || ''))) return fail(res, 400, 'bad', '잘못된 요청이에요.');
      const table = b.target === 'bottle' ? 'bottles' : 'comments';
      const r = b.action === 'delete' ? await db().from(table).delete().eq('id', b.id)
        : await db().from(table).update({ hidden: b.action === 'hide' }).eq('id', b.id);
      if (r.error) throw r.error;
      return send(res, 200, { ok: true });
    }
    fail(res, 405, 'method', '잘못된 요청이에요.');
  } catch (e) {
    console.error(e);
    fail(res, 500, 'server', '서버 오류가 났어요.');
  }
};
