-- =========================================================
-- جدول استبيانات الخدمة (Church Forms & Surveys)
-- =========================================================

create table if not exists public.church_forms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  description text default '',
  fields jsonb not null default '[]'::jsonb,
  is_active boolean default true,
  admin_collaborators text[] default array[]::text[], -- البريد الإلكتروني أو user_id للخدام المشرفين
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.church_form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid references public.church_forms(id) on delete cascade not null,
  responses jsonb not null default '{}'::jsonb,
  submitted_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Indexes
create index if not exists idx_church_forms_user on public.church_forms(user_id);
create index if not exists idx_church_form_responses_form on public.church_form_responses(form_id);

-- Enable RLS
alter table public.church_forms enable row level security;
alter table public.church_form_responses enable row level security;

-- Policies for church_forms
create policy "Anyone can view active forms to submit"
  on public.church_forms for select
  using (is_active = true);

create policy "Creators and collaborators can manage forms"
  on public.church_forms for all
  using (
    auth.uid() = user_id 
    or (auth.jwt() ->> 'email') = any(admin_collaborators)
  );

-- Policies for responses
create policy "Anyone can submit response to active form"
  on public.church_form_responses for insert
  with check (
    exists (
      select 1 from public.church_forms
      where id = form_id and is_active = true
    )
  );

create policy "Form creators and admins can view responses"
  on public.church_form_responses for select
  using (
    exists (
      select 1 from public.church_forms
      where id = form_id and (
        user_id = auth.uid()
        or (auth.jwt() ->> 'email') = any(admin_collaborators)
      )
    )
  );
