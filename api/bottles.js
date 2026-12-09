'use strict';
/* POST /api/bottles { text } : 병 띄우기 */
const { db, sha, send, fail, bodyOf, ms, handler } = require('./_lib');
const rules = require('../rules.js');

module.exports = handler(['POST'], async (req, res, uid) => {
  const text = String(bodyOf(req).text || '').trim();
  if (!text) return fail(res, 400, 'empty', '글을 적어 주세요.');
  if (text.length > 300) return fail(res, 400, 'long', '글은 300자까지 쓸 수 있어요.');

  const blocked = rules.checkBlocking(text);
  if (blocked) return fail(res, 400, blocked.code, blocked.message);

  /* 같은 내용 반복 차단: 최근 24시간 안에 누가 띄웠든 같은 글이 있거나, 내가 예전에 띄운 글이면 거절 */
  const hash = sha('gohae-body:' + rules.normalize(text));
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const dup = await db().from('bottles').select('id', { count: 'exact', head: true })
    .eq('body_hash', hash).or(`created_at.gte.${since},owner.eq.${uid}`);
  if (dup.error) throw dup.error;
  if (dup.count > 0) return fail(res, 409, 'repeat', '같은 내용의 병이 이미 바다에 있어요. 다른 이야기를 적어 주세요.');

  const { data, error } = await db().from('bottles')
    .insert({ owner: uid, body: text, body_hash: hash }).select('id, body, created_at').single();
  if (error) throw error;
  send(res, 200, { bottle: { id: data.id, text: data.body, at: ms(data.created_at) } });
});
