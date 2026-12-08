-- =========================================================
-- جدول الأسئلة المجهولة للخادم (Anonymous Q&A / Saraha for Servants)
-- =========================================================

create table if not exists public.saraha_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  slug text unique not null,
  title text not null default 'صندوق أسئلة واستفسارات الخدمة',
  description text default 'اكتب سؤالك أو استفسارك هنا بكل صراحة وبدون ظهور أي بيانات عن هويتك للخادم.',
  is_active boolean default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.saraha_messages (
  id uuid primary key default gen_random_uuid(),
  link_id uuid references public.saraha_links(id) on delete cascade not null,
  servant_id uuid references auth.users(id) on delete cascade not null,
  content text not null,
  is_read boolean default false,
  is_archived boolean default false,
  reply_text text,
  replied_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Indexes for ultra fast lookup
create index if not exists idx_saraha_links_slug on public.saraha_links(slug);
create index if not exists idx_saraha_links_user on public.saraha_links(user_id);
create index if not exists idx_saraha_messages_link on public.saraha_messages(link_id);
create index if not exists idx_saraha_messages_servant on public.saraha_messages(servant_id);

-- RLS Policies
alter table public.saraha_links enable row level security;
alter table public.saraha_messages enable row level security;

-- saraha_links policies
create policy "Anyone can view active saraha links by slug"
  on public.saraha_links for select
  using (is_active = true);

create policy "Servants can create their own saraha links"
  on public.saraha_links for insert
  with check (auth.uid() = user_id);

create policy "Servants can update their own saraha links"
  on public.saraha_links for update
  using (auth.uid() = user_id);

create policy "Servants can delete their own saraha links"
  on public.saraha_links for delete
  using (auth.uid() = user_id);

-- saraha_messages policies
create policy "Anyone can anonymously insert messages into active links"
  on public.saraha_messages for insert
  with check (
    exists (
      select 1 from public.saraha_links
      where id = link_id and is_active = true
    )
  );

create policy "Servants can view messages sent to them"
  on public.saraha_messages for select
  using (auth.uid() = servant_id);

create policy "Servants can update/reply their messages"
  on public.saraha_messages for update
  using (auth.uid() = servant_id);

create policy "Servants can delete their messages"
  on public.saraha_messages for delete
  using (auth.uid() = servant_id);
