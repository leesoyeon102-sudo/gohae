'use strict';
/* GET  /api/mine : 내가 띄운 병과 달린 댓글 (최신순)
   POST /api/mine : 목록을 열어 봤으니 새 댓글 표시를 지워 달라는 요청 */
const { db, send, ms, bodyOf, handler, UUID_RE } = require('./_lib');

module.exports = handler(['GET', 'POST'], async (req, res, uid) => {
  if (req.method === 'POST') {
    /* 화면에 실제로 보여 준 댓글(ids)만 '본 것'으로 처리. 그 사이에 도착한 댓글은 NEW 로 남음 */
    const seen = Array.isArray(bodyOf(req).ids) ? bodyOf(req).ids.filter(x => UUID_RE.test(String(x))).slice(0, 150) : [];
    if (seen.length) {
      /* 내 병에 달린 댓글인지 확인한 뒤에만 '본 것'으로 바꿈 */
      const c = await db().from('comments').select('id, bottle:bottles(owner)').in('id', seen);
      if (c.error) throw c.error;
      const mineSeen = c.data.filter(x => x.bottle && x.bottle.owner === uid).map(x => x.id);
      if (mineSeen.length) {
        const u = await db().from('comments').update({ seen_by_owner: true }).in('id', mineSeen);
        if (u.error) throw u.error;
      }
    }
    return send(res, 200, { ok: true });
  }

  const bq = await db().from('bottles').select('id, body, created_at, arrived_count')
    .eq('owner', uid).order('created_at', { ascending: false }).limit(100);
  if (bq.error) throw bq.error;
  const ids = bq.data.map(b => b.id);
  let comments = [];
  if (ids.length) {
    const cq = await db().from('comments').select('id, bottle_id, body, created_at, seen_by_owner')
      .in('bottle_id', ids).eq('hidden', false).order('created_at', { ascending: true });
    if (cq.error) throw cq.error;
    comments = cq.data;
  }
  send(res, 200, {
    bottles: bq.data.map(b => ({
      id: b.id, text: b.body, at: ms(b.created_at),
      replies: comments.filter(c => c.bottle_id === b.id).map(c => ({ id: c.id, text: c.body, at: ms(c.created_at), fresh: !c.seen_by_owner }))
    }))
  });
});
