-- 고해(告海) 데이터베이스 설정
-- Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여넣고 Run 하세요. 여러 번 실행해도 안전합니다.

create extension if not exists pgcrypto;

-- 1) 병
create table if not exists bottles (
  id            uuid primary key default gen_random_uuid(),
  owner         text not null,                 -- 익명 번호(브라우저 열쇠의 해시). 운영자 병은 'official'
  body          text not null check (char_length(body) between 1 and 300),
  body_hash     text not null,                 -- 같은 내용 반복 차단용
  created_at    timestamptz not null default now(),
  arrived_count int  not null default 0,       -- 읽고 흘려보낸 사람 수. 3이 되면 바다에서 사라짐
  hidden        boolean not null default false,-- 신고 3번 또는 운영자가 숨김
  official      boolean not null default false -- 운영자가 쓴 병
);
create index if not exists bottles_owner_idx   on bottles (owner, created_at desc);
create index if not exists bottles_sea_idx     on bottles (created_at) where hidden = false;
create index if not exists bottles_hash_idx    on bottles (body_hash, created_at);

-- 2) 도착 기록 (누가 어떤 병을 받았나)
create table if not exists assignments (
  bottle_id   uuid not null references bottles(id) on delete cascade,
  user_id     text not null,
  assigned_at timestamptz not null default now(),
  status      text not null default 'open' check (status in ('open','read')),
  primary key (bottle_id, user_id)
);
create index if not exists assignments_user_idx on assignments (user_id, status, assigned_at);

-- 3) 댓글
create table if not exists comments (
  id             uuid primary key default gen_random_uuid(),
  bottle_id      uuid not null references bottles(id) on delete cascade,
  author         text not null,
  body           text not null check (char_length(body) between 1 and 200),
  created_at     timestamptz not null default now(),
  hidden         boolean not null default false,
  seen_by_owner  boolean not null default false,
  unique (bottle_id, author)                   -- 병 하나에 한 사람이 한 번만
);
create index if not exists comments_bottle_idx on comments (bottle_id, created_at);
create index if not exists comments_author_idx on comments (author, created_at desc);

-- 4) 신고
create table if not exists reports (
  id          uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('bottle','comment')),
  target_id   uuid not null,
  reporter    text not null,
  created_at  timestamptz not null default now(),
  unique (target_type, target_id, reporter)    -- 같은 사람이 같은 글을 두 번 신고할 수 없음
);
create index if not exists reports_target_idx on reports (target_type, target_id);

-- 보안: 표는 서버(서비스 키)만 열 수 있습니다. 브라우저가 직접 읽거나 쓸 수 없습니다.
alter table bottles     enable row level security;
alter table assignments enable row level security;
alter table comments    enable row level security;
alter table reports     enable row level security;

-- 내 바다에 병이 p_want 개가 되도록 채우고, 지금 내 바다의 병을 돌려줍니다.
--  · 내 병, 이미 받아 본 병(읽었든 24시간이 지났든), 숨겨진 병, 3명이 찬 병은 제외
--  · 오래된 병부터. 읽기 전이라도 배정 중인 자리는 인원에 포함해 4명째가 받는 일을 막음
create or replace function top_up_sea(p_user text, p_want int)
returns table (id uuid, body text, created_at timestamptz, official boolean, assigned_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_active int;
  v_need   int;
begin
  select count(*) into v_active
    from assignments a
   where a.user_id = p_user and a.status = 'open' and a.assigned_at > now() - interval '24 hours';
  v_need := p_want - v_active;

  if v_need > 0 then
    with picked as (
      select b.id as bid
        from bottles b
       where b.hidden = false
         and b.owner <> p_user
         and not exists (select 1 from assignments x where x.bottle_id = b.id and x.user_id = p_user)
         and b.arrived_count + (
               select count(*) from assignments y
                where y.bottle_id = b.id and y.status = 'open' and y.assigned_at > now() - interval '24 hours'
             ) < 3
       order by b.created_at asc
       limit v_need
         for update of b skip locked
    )
    insert into assignments (bottle_id, user_id)
    select bid, p_user from picked
    on conflict do nothing;
  end if;

  return query
    select b.id, b.body, b.created_at, b.official, a.assigned_at
      from assignments a
      join bottles b on b.id = a.bottle_id
     where a.user_id = p_user and a.status = 'open'
       and a.assigned_at > now() - interval '24 hours'
       and b.hidden = false
     order by a.assigned_at asc;
end $$;

-- 병을 읽고 흘려보냅니다. 댓글이 있으면 함께 남깁니다. 성공하면 true
create or replace function finish_read(p_user text, p_bottle uuid, p_comment text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_row assignments%rowtype;
begin
  select * into v_row from assignments
   where bottle_id = p_bottle and user_id = p_user
     and status = 'open' and assigned_at > now() - interval '24 hours'
   for update;
  if not found then return false; end if;

  update assignments set status = 'read' where bottle_id = p_bottle and user_id = p_user;
  update bottles set arrived_count = arrived_count + 1 where id = p_bottle;

  if p_comment is not null and char_length(btrim(p_comment)) > 0 then
    insert into comments (bottle_id, author, body) values (p_bottle, p_user, btrim(p_comment))
    on conflict (bottle_id, author) do nothing;
  end if;
  return true;
end $$;

-- 이 두 함수는 서버(service_role)만 실행할 수 있습니다.
revoke all on function top_up_sea(text, int)       from public, anon, authenticated;
revoke all on function finish_read(text, uuid, text) from public, anon, authenticated;
grant execute on function top_up_sea(text, int)       to service_role;
grant execute on function finish_read(text, uuid, text) to service_role;

-- 서버 함수가 쓰는 service_role 에 표 권한을 직접 줍니다.
-- (프로젝트를 만들 때 "Grant API access to new tables automatically" 를 끈 경우에도 동작하게 하기 위함)
grant usage on schema public to service_role;
grant all on bottles, assignments, comments, reports to service_role;
