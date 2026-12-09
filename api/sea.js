'use strict';
/* GET /api/sea : 내 바다에 병이 4개가 되도록 채우고, 지금 내 바다의 병을 돌려줍니다. */
const { db, send, ms, handler, SEA_SIZE } = require('./_lib');

module.exports = handler(['GET'], async (req, res, uid) => {
  const { data, error } = await db().rpc('top_up_sea', { p_user: uid, p_want: SEA_SIZE });
  if (error) throw error;
  send(res, 200, {
    bottles: (data || []).map(r => ({ id: r.id, text: r.body, at: ms(r.created_at), official: r.official, assignedAt: ms(r.assigned_at) }))
  });
});
