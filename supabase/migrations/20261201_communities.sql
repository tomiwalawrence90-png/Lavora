-- Run the contents of this file in Supabase SQL Editor (not its path).
create table if not exists public.communities (
 id uuid primary key default gen_random_uuid(), slug text not null unique,
 name text not null check (char_length(name) between 3 and 60),
 description text not null default '' check (char_length(description) <= 300),
 game_slug text, is_official boolean not null default false,
 creator_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create table if not exists public.community_members (
 community_id uuid not null references public.communities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(community_id,user_id)
);
create table if not exists public.community_posts (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.communities(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(title) between 3 and 160),
 content text not null check (char_length(content) between 1 and 5000),
 created_at timestamptz not null default now()
);
create table if not exists public.community_post_votes (
 post_id uuid not null references public.community_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 value smallint not null check (value in (-1,1)),
 created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.community_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.community_posts(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists community_posts_feed_idx on public.community_posts(community_id,created_at desc);
create index if not exists community_comments_post_idx on public.community_comments(post_id,created_at);
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_post_votes enable row level security;
alter table public.community_comments enable row level security;
drop policy if exists "Communities are readable" on public.communities;
create policy "Communities are readable" on public.communities for select to authenticated using (true);
drop policy if exists "Members create nonofficial communities" on public.communities;
create policy "Members create nonofficial communities" on public.communities for insert to authenticated with check (auth.uid()=creator_id and not is_official and game_slug is null);
drop policy if exists "Members can join communities" on public.community_members;
create policy "Members can join communities" on public.community_members for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Members can leave communities" on public.community_members;
create policy "Members can leave communities" on public.community_members for delete to authenticated using (auth.uid()=user_id);
drop policy if exists "Memberships are readable" on public.community_members;
create policy "Memberships are readable" on public.community_members for select to authenticated using (true);
drop policy if exists "Community posts are readable" on public.community_posts;
create policy "Community posts are readable" on public.community_posts for select to authenticated using (true);
drop policy if exists "Members can post in joined communities" on public.community_posts;
create policy "Members can post in joined communities" on public.community_posts for insert to authenticated with check (auth.uid()=author_id and exists(select 1 from public.community_members m where m.community_id=community_posts.community_id and m.user_id=auth.uid()));
drop policy if exists "Community post votes are readable" on public.community_post_votes;
create policy "Community post votes are readable" on public.community_post_votes for select to authenticated using (true);
drop policy if exists "Members can vote once per post" on public.community_post_votes;
create policy "Members can vote once per post" on public.community_post_votes for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Members can change their vote" on public.community_post_votes;
create policy "Members can change their vote" on public.community_post_votes for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists "Members can remove their vote" on public.community_post_votes;
create policy "Members can remove their vote" on public.community_post_votes for delete to authenticated using (auth.uid()=user_id);
drop policy if exists "Community comments are readable" on public.community_comments;
create policy "Community comments are readable" on public.community_comments for select to authenticated using (true);
drop policy if exists "Members can comment in joined communities" on public.community_comments;
create policy "Members can comment in joined communities" on public.community_comments for insert to authenticated with check (auth.uid()=author_id and exists(select 1 from public.community_posts p join public.community_members m on m.community_id=p.community_id where p.id=community_comments.post_id and m.user_id=auth.uid()));
-- Official game hubs are maintained by LAVORA and cannot be created or edited by users.
insert into public.communities(slug,name,description,game_slug,is_official) values
 ('game-ea-sports-fc','EA SPORTS FC','Official LAVORA hub for EA SPORTS FC players.','ea-sports-fc',true),
 ('game-fortnite','Fortnite','Official LAVORA hub for Fortnite players.','fortnite',true),
 ('game-call-of-duty-mobile','Call of Duty Mobile','Official LAVORA hub for Call of Duty Mobile players.','call-of-duty-mobile',true),
 ('game-minecraft','Minecraft','Official LAVORA hub for Minecraft players.','minecraft',true),
 ('game-valorant','Valorant','Official LAVORA hub for Valorant players.','valorant',true),
 ('game-free-fire','Free Fire','Official LAVORA hub for Free Fire players.','free-fire',true),
 ('game-mobile-legends','Mobile Legends','Official LAVORA hub for Mobile Legends players.','mobile-legends',true),
 ('game-pubg-mobile','PUBG Mobile','Official LAVORA hub for PUBG Mobile players.','pubg-mobile',true),
 ('game-roblox','Roblox','Official LAVORA hub for Roblox players.','roblox',true),
 ('game-genshin-impact','Genshin Impact','Official LAVORA hub for Genshin Impact players.','genshin-impact',true)
on conflict(slug) do nothing;
