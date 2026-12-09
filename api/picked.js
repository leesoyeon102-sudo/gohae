'use strict';
/* GET /api/picked : 내가 댓글을 남긴 병 (최신순). 읽기만 하고 흘려보낸 병은 없음 */
const { db, send, ms, handler } = require('./_lib');

module.exports = handler(['GET'], async (req, res, uid) => {
  const q = await db().from('comments')
    .select('id, body, created_at, bottle:bottles(id, body, created_at, official)')
    .eq('author', uid).order('created_at', { ascending: false }).limit(100);
  if (q.error) throw q.error;
  send(res, 200, {
    bottles: q.data.filter(c => c.bottle).map(c => ({
      id: c.bottle.id, text: c.bottle.body, at: ms(c.bottle.created_at), official: c.bottle.official,
      myReply: c.body, repliedAt: ms(c.created_at)
    }))
  });
});
