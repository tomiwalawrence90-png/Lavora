-- LAVORA private one-to-one messaging
-- Run once in Supabase Dashboard -> SQL Editor. Safe to re-run.
create table if not exists public.private_conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users(id) on delete cascade,
  user_two uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint private_conversations_distinct_users check (user_one <> user_two),
  constraint private_conversations_pair_order check (user_one < user_two),
  constraint private_conversations_unique_pair unique (user_one,user_two)
);

create table if not exists public.private_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.private_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists private_messages_conversation_created_idx
  on public.private_messages(conversation_id,created_at);

alter table public.private_conversations enable row level security;
alter table public.private_messages enable row level security;

drop policy if exists "Members can view their private conversations" on public.private_conversations;
create policy "Members can view their private conversations"
on public.private_conversations for select to authenticated
using (auth.uid() = user_one or auth.uid() = user_two);

drop policy if exists "Members can start private conversations" on public.private_conversations;
create policy "Members can start private conversations"
on public.private_conversations for insert to authenticated
with check (
  (auth.uid() = user_one or auth.uid() = user_two)
  and user_one < user_two
);

drop policy if exists "Members can update their private conversations" on public.private_conversations;
create policy "Members can update their private conversations"
on public.private_conversations for update to authenticated
using (auth.uid() = user_one or auth.uid() = user_two)
with check (auth.uid() = user_one or auth.uid() = user_two);

drop policy if exists "Conversation members can read private messages" on public.private_messages;
create policy "Conversation members can read private messages"
on public.private_messages for select to authenticated
using (exists (
  select 1 from public.private_conversations c
  where c.id = conversation_id and (c.user_one = auth.uid() or c.user_two = auth.uid())
));

drop policy if exists "Conversation members can send private messages" on public.private_messages;
create policy "Conversation members can send private messages"
on public.private_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.private_conversations c
    where c.id = conversation_id and (c.user_one = auth.uid() or c.user_two = auth.uid())
  )
);

-- Keep the conversation list sorted by latest activity.
create or replace function public.touch_private_conversation()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  update public.private_conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists private_message_touch_conversation on public.private_messages;
create trigger private_message_touch_conversation
after insert on public.private_messages
for each row execute function public.touch_private_conversation();

-- Supabase Realtime must be enabled for private_messages for instant incoming messages.
do $$
begin
  alter publication supabase_realtime add table public.private_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
