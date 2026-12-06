-- =========================================================
-- 9-20) 공지사항
--
--   관리자가 공지를 등록/수정/삭제하고, 회원은 홈과 공지사항 화면에서 읽습니다.
--
--   규칙
--     - 읽기: 회원권이 유효한 회원과 관리자 (can_view_member_content). 로그인하지 않은 방문자는 볼 수 없습니다.
--     - 쓰기: 관리자만. 제목은 1~100자, 내용은 5000자 이하 (줄바꿈 포함 그대로 보여 줌)
--     - 상단 고정(pinned): 켜면 목록 맨 위에 나옵니다. 그 밖에는 최신순입니다.
--     - 표(notices)는 직접 읽고 쓸 수 없고 아래 함수로만 접근합니다. (다른 표들과 같은 방식)
--
--   ⚠️ 순서: 코드와 SQL 중 어느 쪽을 먼저 반영해도 사이트가 깨지지 않습니다. (SQL 전에는 공지 칸이 비어 보입니다)
--   다시 실행해도 안전합니다.
--
-- 실행: Supabase 대시보드 → SQL Editor에 붙여넣고 Run
-- =========================================================

create table if not exists public.notices (
  id         bigint generated always as identity primary key,
  title      text not null check (char_length(title) between 1 and 100),
  body       text not null default '' check (char_length(body) <= 5000),
  pinned     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;

create index if not exists notices_order_idx on public.notices (pinned desc, created_at desc);

comment on table public.notices is '공지사항. 접근은 get_notices / admin_save_notice / admin_delete_notice 함수로만';


-- 1) 회원/관리자: 공지 목록 (상단 고정 먼저, 그다음 최신순)
create or replace function public.get_notices(p_limit integer default 50)
returns table (id bigint, title text, body text, pinned boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if not public.can_view_member_content() then
    raise exception '회원권이 유효한 회원만 이용할 수 있습니다.' using errcode = 'MB004';
  end if;

  return query
  select n.id, n.title, n.body, n.pinned, n.created_at
    from public.notices n
   order by n.pinned desc, n.created_at desc, n.id desc
   limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

revoke execute on function public.get_notices(integer) from public, anon;
grant execute on function public.get_notices(integer) to authenticated;


-- 2) 관리자: 공지 저장 (p_id가 비어 있으면 새로 등록, 있으면 수정). 돌려주는 값: 공지 번호
create or replace function public.admin_save_notice(p_id bigint, p_title text, p_body text, p_pinned boolean)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_title, ''));
  b text := btrim(coalesce(p_body, ''));
  saved bigint;
begin
  perform public.require_admin();

  if char_length(t) < 1 or char_length(t) > 100 then
    raise exception '제목은 1~100자로 입력해 주세요.' using errcode = 'MB004';
  end if;
  if char_length(b) > 5000 then
    raise exception '내용은 5000자 이하로 입력해 주세요.' using errcode = 'MB004';
  end if;

  if p_id is null then
    insert into public.notices (title, body, pinned)
    values (t, b, coalesce(p_pinned, false))
    returning id into saved;
  else
    update public.notices
       set title = t, body = b, pinned = coalesce(p_pinned, false), updated_at = now()
     where id = p_id
    returning id into saved;
    if saved is null then
      raise exception '공지를 찾을 수 없습니다.' using errcode = 'MB002';
    end if;
  end if;
  return saved;
end;
$$;

revoke execute on function public.admin_save_notice(bigint, text, text, boolean) from public, anon;
grant execute on function public.admin_save_notice(bigint, text, text, boolean) to authenticated;


-- 3) 관리자: 공지 삭제
create or replace function public.admin_delete_notice(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  delete from public.notices where id = p_id;
  if not found then
    raise exception '공지를 찾을 수 없습니다.' using errcode = 'MB002';
  end if;
end;
$$;

revoke execute on function public.admin_delete_notice(bigint) from public, anon;
grant execute on function public.admin_delete_notice(bigint) to authenticated;
