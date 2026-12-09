/* 고해(告海) 글 검사 규칙. 서버(api/*)와 브라우저(index.html)가 같은 파일을 씁니다.
   - link / banned / repeat 는 서버가 최종 판단합니다 (막음)
   - crisis / contact 는 안내만 합니다 (막지 않음)
   목록은 시작용입니다. 운영하면서 실제로 들어오는 글을 보고 다듬어 주세요. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GohaeRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function squash(s) { return String(s).toLowerCase().replace(/[\s​-‍﻿.,!?~\-_*'"`·ㆍ]+/g, ''); }

  /* ① 링크: 막음 */
  var LINK_RE = /(https?:\/\/|ftp:\/\/|www\.|[^\s.]\.(com|net|org|kr|io|ly|link|app|xyz|site|shop|info|biz|gg|tv|cc)\b|bit\.ly|t\.me\/|open\.kakao|kakao\.com)/i;
  function hasLink(text) {
    var t = String(text);
    var dotted = t.replace(/\s*(\(dot\)|\[dot\]|\{dot\}|\bdot\b|점)\s*(?=(com|net|kr|org|co)\b)/gi, '.').replace(/\s*\.\s*/g, '.');
    return LINK_RE.test(t) || LINK_RE.test(dotted);
  }

  /* ② 힘든 마음을 쓴 글: 안내만 */
  var CRISIS = ['죽고싶', '죽어버리고', '죽을래', '죽어야겠', '자살', '목숨을끊', '스스로목숨', '삶을끝', '삶을마감', '사라지고싶', '사라져버리고싶', '살기싫', '살고싶지않', '자해', '극단적인선택', '극단적선택', '세상을떠나고싶', '없어지고싶'];
  function hasCrisis(text) {
    var s = squash(text);
    return CRISIS.some(function (k) { return s.indexOf(k) !== -1; });
  }

  /* ③ 연락처·실명: 안내만 */
  var PHONE_RE = /(\+?82[-.\s]?)?0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/;
  var EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  var ADDR_RE = /\d+\s?번지|[가-힣]+[시도]\s?[가-힣]+[구군]\s?[가-힣0-9]+(로|길|동)/;
  function hasContact(text) {
    var t = String(text);
    return PHONE_RE.test(t) || EMAIL_RE.test(t) || ADDR_RE.test(t);
  }

  /* ④ 욕설·광고: 막음 (오탐을 줄이려고 짧은 목록으로 시작) */
  var BANNED = ['씨발', 'ㅅㅂ', 'ㅆㅂ', '시발놈', '시발년', '병신', '개새끼', '좆', '지랄', '썅', '씹새', '미친년', '미친놈', '꺼져라',
    '오픈채팅', '텔레그램', '카지노', '스포츠토토', '토토사이트', '바카라', '대출상담', '수익보장', '무료상담', '출장안마', '성매매', '조건만남'];
  function hasBanned(text) {
    var s = squash(text);
    return BANNED.some(function (k) { return s.indexOf(squash(k)) !== -1; });
  }

  /* 같은 내용 반복 차단용: 띄어쓰기·문장부호를 없애고 소문자로 */
  function normalize(text) { return squash(text); }

  /* 서버가 쓰는 종합 검사. 문제가 없으면 null, 있으면 { code, message } */
  function checkBlocking(text) {
    if (hasLink(text)) return { code: 'link', message: '링크는 넣을 수 없어요. 주소를 지우고 다시 시도해 주세요.' };
    if (hasBanned(text)) return { code: 'banned', message: '다른 사람이 읽기에 불편한 표현이나 광고 문구가 들어 있어요. 조금만 고쳐 주세요.' };
    return null;
  }

  return { hasLink: hasLink, hasCrisis: hasCrisis, hasContact: hasContact, hasBanned: hasBanned, normalize: normalize, checkBlocking: checkBlocking, squash: squash };
});
