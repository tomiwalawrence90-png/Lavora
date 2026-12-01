-- Run the contents of this file in Supabase SQL Editor (not its path). Safe to run more than once.
-- Home-feed likes and comments used to live only in each phone's localStorage, so nobody else could see them.
-- This moves them into shared tables and turns on Realtime for them and for the communities tables.

create table if not exists public.post_likes (
 post_id text not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (post_id, user_id)
);
create table if not exists public.post_comments (
 id uuid primary key default gen_random_uuid(),
 post_id text not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 500),
 created_at timestamptz not null default now()
);
create index if not exists post_likes_post_idx on public.post_likes(post_id);
create index if not exists post_comments_post_idx on public.post_comments(post_id, created_at);

alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

drop policy if exists "Likes are readable" on public.post_likes;
create policy "Likes are readable" on public.post_likes for select to authenticated using (true);
drop policy if exists "Members like as themselves" on public.post_likes;
create policy "Members like as themselves" on public.post_likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Members remove their own like" on public.post_likes;
create policy "Members remove their own like" on public.post_likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Post comments are readable" on public.post_comments;
create policy "Post comments are readable" on public.post_comments for select to authenticated using (true);
drop policy if exists "Members comment as themselves" on public.post_comments;
create policy "Members comment as themselves" on public.post_comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Members delete their own comments" on public.post_comments;
create policy "Members delete their own comments" on public.post_comments for delete to authenticated using (auth.uid() = user_id);

-- Realtime delete events need the full old row.
alter table public.post_likes replica identity full;
alter table public.post_comments replica identity full;
alter table public.community_post_votes replica identity full;

-- When a post is deleted, remove its likes and comments too.
create or replace function public.cleanup_post_engagement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 delete from public.post_likes where post_id = old.id::text;
 delete from public.post_comments where post_id = old.id::text;
 return old;
end $$;
drop trigger if exists posts_cleanup_engagement on public.posts;
create trigger posts_cleanup_engagement after delete on public.posts
for each row execute function public.cleanup_post_engagement();

-- Turn on Realtime (each table is added once; already-added tables are skipped).
do $$
declare t text;
begin
 foreach t in array array['post_likes','post_comments','community_post_votes','community_comments','community_posts'] loop
  begin
   execute format('alter publication supabase_realtime add table public.%I', t);
  exception when duplicate_object then null;
  when undefined_object then null;
  end;
 end loop;
end $$;
