'use strict';
/* POST /api/read { bottleId, comment? } : 읽고 흘려보내기 / 댓글 남기고 흘려보내기 */
const { db, send, fail, bodyOf, handler, UUID_RE } = require('./_lib');
const rules = require('../rules.js');

module.exports = handler(['POST'], async (req, res, uid) => {
  const b = bodyOf(req);
  if (!UUID_RE.test(String(b.bottleId || ''))) return fail(res, 400, 'bad', '잘못된 요청이에요.');
  let comment = null;
  if (typeof b.comment === 'string' && b.comment.trim()) {
    comment = b.comment.trim();
    if (comment.length > 200) return fail(res, 400, 'long', '댓글은 200자까지 쓸 수 있어요.');
    const blocked = rules.checkBlocking(comment);
    if (blocked) return fail(res, 400, blocked.code, blocked.message);
  }
  const { data, error } = await db().rpc('finish_read', { p_user: uid, p_bottle: b.bottleId, p_comment: comment });
  if (error) throw error;
  if (!data) return fail(res, 409, 'gone', '이 병은 이미 바다로 돌아갔어요.');
  send(res, 200, { ok: true, commented: !!comment });
});
