'use strict';
/* POST /api/report { type: 'bottle'|'comment', id } : 신고. 서로 다른 3명이 신고하면 자동으로 숨김 */
const { db, send, fail, bodyOf, handler, UUID_RE, REPORT_HIDE_AT } = require('./_lib');

module.exports = handler(['POST'], async (req, res, uid) => {
  const { type, id } = bodyOf(req);
  if (!['bottle', 'comment'].includes(type) || !UUID_RE.test(String(id || ''))) return fail(res, 400, 'bad', '잘못된 요청이에요.');

  /* 내가 받아 본 병, 또는 내 병에 달린 댓글만 신고할 수 있음 */
  if (type === 'bottle') {
    const a = await db().from('assignments').select('bottle_id', { head: true, count: 'exact' }).eq('bottle_id', id).eq('user_id', uid);
    if (a.error) throw a.error;
    if (!a.count) return fail(res, 403, 'forbidden', '신고할 수 없는 글이에요.');
  } else {
    const c = await db().from('comments').select('id, bottle:bottles(owner)').eq('id', id).maybeSingle();
    if (c.error) throw c.error;
    if (!c.data || !c.data.bottle || c.data.bottle.owner !== uid) return fail(res, 403, 'forbidden', '신고할 수 없는 글이에요.');
  }

  const ins = await db().from('reports').insert({ target_type: type, target_id: id, reporter: uid });
  if (ins.error && ins.error.code !== '23505') throw ins.error;   // 23505: 이미 신고함. 조용히 성공으로 처리

  const n = await db().from('reports').select('id', { head: true, count: 'exact' }).eq('target_type', type).eq('target_id', id);
  if (n.error) throw n.error;
  if (n.count >= REPORT_HIDE_AT) {
    const u = await db().from(type === 'bottle' ? 'bottles' : 'comments').update({ hidden: true }).eq('id', id);
    if (u.error) throw u.error;
  }
  send(res, 200, { ok: true });
});
