-- MMR Studios shared idea board. Apply once to a dedicated Supabase project.
begin;

create schema mmr_internal;
revoke all on schema mmr_internal from public, anon, authenticated;
grant usage on schema mmr_internal to anon, authenticated;

create table mmr_internal.mmr_ideas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 6000),
  category text not null check (category in ('video', 'movie', 'meme', 'other')),
  status text not null check (status in ('idea', 'working')),
  due_date date,
  author text not null check (char_length(btrim(author)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mmr_ideas_created_idx on mmr_internal.mmr_ideas(created_at desc);
create index mmr_ideas_owner_idx on mmr_internal.mmr_ideas(owner_id);
create table mmr_internal.mmr_studio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- No direct table permissions for visitors or contributors. Only the restricted
-- functions below may return public board data or modify an idea.
alter table mmr_internal.mmr_ideas enable row level security;
alter table mmr_internal.mmr_studio_admins enable row level security;
revoke all on table mmr_internal.mmr_ideas, mmr_internal.mmr_studio_admins from public, anon, authenticated;

create function mmr_internal.mmr_can_edit(p_owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    and (coalesce(p_owner = auth.uid(), false)
      or exists (select 1 from mmr_internal.mmr_studio_admins where user_id = auth.uid()));
$$;
revoke all on function mmr_internal.mmr_can_edit(uuid) from public, anon, authenticated;

-- Explicitly omit owner IDs and account information from the public response.
create function mmr_internal.mmr_idea_json(p_idea mmr_internal.mmr_ideas)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_idea.id, 'title', p_idea.title, 'description', p_idea.description,
    'category', p_idea.category, 'status', p_idea.status,
    'dueDate', p_idea.due_date, 'author', p_idea.author,
    'createdAt', p_idea.created_at, 'updatedAt', p_idea.updated_at,
    'canEdit', mmr_internal.mmr_can_edit(p_idea.owner_id)
  );
$$;
revoke all on function mmr_internal.mmr_idea_json(mmr_internal.mmr_ideas) from public, anon, authenticated;

create function mmr_internal.mmr_get_board()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(mmr_internal.mmr_idea_json(i) order by i.created_at desc), '[]'::jsonb)
  from mmr_internal.mmr_ideas i;
$$;
revoke all on function mmr_internal.mmr_get_board() from public, anon, authenticated;
grant execute on function mmr_internal.mmr_get_board() to anon, authenticated;

create function mmr_internal.mmr_save_idea(
  p_id uuid, p_title text, p_description text, p_category text,
  p_status text, p_due_date date, p_author text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  result mmr_internal.mmr_ideas;
  safe_title text := btrim(coalesce(p_title, ''));
  safe_description text := btrim(coalesce(p_description, ''));
  safe_author text := coalesce(nullif(btrim(p_author), ''), 'Studio member');
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false') = 'true' then
    raise exception 'Sign in to contribute.';
  end if;
  if char_length(safe_title) not between 1 and 160 then
    raise exception 'Enter a title (1–160 characters).';
  end if;
  if char_length(safe_description) > 6000 or char_length(safe_author) > 80 then
    raise exception 'Description or name is too long.';
  end if;
  if p_category is null or p_category not in ('video','movie','meme','other')
     or p_status is null or p_status not in ('idea','working') then
    raise exception 'Choose a valid category and status.';
  end if;
  if p_id is null then
    insert into mmr_internal.mmr_ideas(owner_id,title,description,category,status,due_date,author)
    values (auth.uid(),safe_title,safe_description,p_category,p_status,p_due_date,safe_author)
    returning * into result;
  else
    update mmr_internal.mmr_ideas
    set title=safe_title, description=safe_description, category=p_category,
        status=p_status, due_date=p_due_date, author=safe_author, updated_at=now()
    where id=p_id and mmr_internal.mmr_can_edit(owner_id)
    returning * into result;
    if not found then raise exception 'Idea not found or you do not have permission to edit it.'; end if;
  end if;
  return mmr_internal.mmr_idea_json(result);
end;
$$;
revoke all on function mmr_internal.mmr_save_idea(uuid,text,text,text,text,date,text) from public, anon, authenticated;
grant execute on function mmr_internal.mmr_save_idea(uuid,text,text,text,text,date,text) to authenticated;

create function mmr_internal.mmr_delete_idea(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false') = 'true' then
    raise exception 'Sign in to contribute.';
  end if;
  delete from mmr_internal.mmr_ideas where id=p_id and mmr_internal.mmr_can_edit(owner_id);
  if not found then raise exception 'Idea not found or you do not have permission to delete it.'; end if;
  return true;
end;
$$;
revoke all on function mmr_internal.mmr_delete_idea(uuid) from public, anon, authenticated;
grant execute on function mmr_internal.mmr_delete_idea(uuid) to authenticated;

-- Public RPC facade. These functions run as the caller; the narrowly granted,
-- security-definer implementations reside exclusively in the unexposed schema.
create function public.mmr_get_board()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select mmr_internal.mmr_get_board(); $$;
revoke all on function public.mmr_get_board() from public, anon, authenticated;
grant execute on function public.mmr_get_board() to anon, authenticated;

create function public.mmr_save_idea(
  p_id uuid, p_title text, p_description text, p_category text,
  p_status text, p_due_date date, p_author text
)
returns jsonb language sql security invoker set search_path = ''
as $$ select mmr_internal.mmr_save_idea(p_id,p_title,p_description,p_category,p_status,p_due_date,p_author); $$;
revoke all on function public.mmr_save_idea(uuid,text,text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.mmr_save_idea(uuid,text,text,text,text,date,text) to authenticated;

create function public.mmr_delete_idea(p_id uuid)
returns boolean language sql security invoker set search_path = ''
as $$ select mmr_internal.mmr_delete_idea(p_id); $$;
revoke all on function public.mmr_delete_idea(uuid) from public, anon, authenticated;
grant execute on function public.mmr_delete_idea(uuid) to authenticated;

commit;
