'use strict';
/* 글 검사 규칙 시험. 실행: npm test */
const R = require('../rules.js');
let fail = 0;
function t(label, got, want) { const ok = got === want; if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok ? '' : ' (got ' + got + ')')); }

t('링크: https 주소', R.hasLink('여기 https://abc.com 봐요'), true);
t('링크: naver.com', R.hasLink('naver.com 가봐'), true);
t('링크: 한글 뒤 .com', R.hasLink('네이버.com'), true);
t('링크: 점 com 으로 풀어 쓰기', R.hasLink('naver 점 com'), true);
t('링크: www', R.hasLink('www.abc'), true);
t('링크 아님: 일반 문장', R.hasLink('오늘 힘들었어요. 그래도 괜찮아요...'), false);
t('링크 아님: 3.5점', R.hasLink('점수가 3.5점이에요'), false);

t('힘든 마음: 죽고 싶', R.hasCrisis('너무 힘들어서 죽고 싶어요'), true);
t('힘든 마음: 띄어쓰기 섞임', R.hasCrisis('사라 지고 싶다'), true);
t('힘든 마음 아님: 웃겨 죽을 것 같아요', R.hasCrisis('웃겨 죽을 것 같아요'), false);
t('힘든 마음 아님: 관계를 끝내고 싶어요', R.hasCrisis('이 관계를 끝내고 싶어요'), false);

t('연락처: 전화번호', R.hasContact('010-1234-5678로 연락줘'), true);
t('연락처: 이메일', R.hasContact('a.b@gmail.com'), true);
t('연락처 아님: 일반 문장', R.hasContact('3년 만난 사람이랑 헤어졌어요'), false);

t('욕설: 띄어 써도 걸림', R.hasBanned('씨 발 진짜'), true);
t('욕설 아님: 토토로', R.hasBanned('이웃집 토토로 보고 싶어요'), false);
t('욕설 아님: 시발점', R.hasBanned('이게 시발점이었어요'), false);
t('욕설 아님: 도박을 끊고 싶다는 고백', R.hasBanned('도박을 끊고 싶어요'), false);

t('종합 검사: 문제 없음은 null', R.checkBlocking('오늘 하루 수고했어요'), null);
t('종합 검사: 링크는 link', R.checkBlocking('안녕 www.a.com').code, 'link');

console.log(fail ? '\n실패 ' + fail + '건' : '\n모두 통과');
process.exit(fail ? 1 : 0);
