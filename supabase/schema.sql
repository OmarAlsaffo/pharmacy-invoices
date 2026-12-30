-- قسم القوائم: منفصل عن أي شي ثاني بالمشروع. كل الوصول عبر الدوال public.invoices_*
create schema invoices;
revoke all on schema invoices from public, anon;
grant usage on schema invoices to authenticated, service_role;

create table invoices.staff(
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  name text not null check (length(name) between 1 and 60),
  role text not null default 'staff' check (role in ('admin','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now());

create table invoices.docs(
  kind text not null check (kind in ('invoices','payments','returns')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data jsonb not null default '{}',
  deleted boolean not null default false,
  rev bigint not null,
  created_by uuid, created_at timestamptz not null default now(),
  updated_by uuid, updated_at timestamptz not null default now(),
  primary key (kind, id));
create index docs_rev on invoices.docs(rev);
create sequence invoices.rev_seq;

-- سجل الحركات. الاسم ينحفظ وياه حتى يبقى واضح إذا انحذف الموظف
create table invoices.log(
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid, who text not null, action text not null, kind text not null, doc_id text not null,
  before jsonb, after jsonb);
create index log_at on invoices.log(at desc);

create table invoices.setup(code_hash text primary key);

alter table invoices.staff enable row level security;
alter table invoices.docs enable row level security;
alter table invoices.log enable row level security;
alter table invoices.setup enable row level security;
grant select, insert, update, delete on invoices.staff, invoices.setup to service_role;

create function invoices.role() returns text language sql stable security definer set search_path = '' as
$$ select s.role from invoices.staff s where s.user_id = (select auth.uid()) and s.active $$;
revoke all on function invoices.role() from public, anon;
grant execute on function invoices.role() to authenticated;

create function public.invoices_me() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('id', s.user_id, 'name', s.name, 'role', s.role) from invoices.staff s where s.user_id = (select auth.uid()) and s.active $$;

-- التغييرات بعد رقم معين، 500 بكل مرة
create function public.invoices_pull(p_since bigint default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if invoices.role() is null then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'id', d.id, 'data', case when d.deleted then null else d.data end, 'deleted', d.deleted, 'rev', d.rev,
      'by', c.name, 'ed', u.name, 'at', d.updated_at) order by d.rev)
    from (select * from invoices.docs where rev > p_since order by rev limit 500) d
    left join invoices.staff c on c.user_id = d.created_by left join invoices.staff u on u.user_id = d.updated_by), '[]');
end $$;

create function public.invoices_put(p_kind text, p_id text, p_data jsonb, p_rev bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text := invoices.role(); o invoices.docs; v jsonb := p_data; k text; a numeric; paid numeric; tot numeric; n bigint; s numeric;
begin
  if v_role is null then raise exception 'not_allowed'; end if;
  if jsonb_typeof(v) is distinct from 'object' or length(v::text) > 262144 then raise exception 'bad_data'; end if;
  perform pg_advisory_xact_lock(hashtext('invoices.docs'));
  select * into o from invoices.docs where kind = p_kind and id = p_id;
  if o.id is not null then
    if o.deleted and v_role <> 'admin' then raise exception 'conflict'; end if;
    if not o.deleted and p_rev is distinct from o.rev then raise exception 'conflict'; end if;
  elsif p_rev is not null then raise exception 'conflict'; end if;

  if p_kind = 'invoices' then
    if jsonb_typeof(v->'total') is distinct from 'number' or (v->>'total')::numeric <= 0 or coalesce(v->>'supplier','') = ''
      or coalesce(v->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad_data'; end if;
    -- رقمين سوة من موظفين: الثاني ياخذ التالي
    if o.id is null or o.deleted then
      s := case when jsonb_typeof(v->'serial') = 'number' then (v->>'serial')::numeric end;
      if s is null or s < 1 or exists (select 1 from invoices.docs d where d.kind = 'invoices' and not d.deleted and d.data->'serial' = to_jsonb(s)) then
        select coalesce(max((d.data->>'serial')::numeric), 0) + 1 into s from invoices.docs d where d.kind = 'invoices' and not d.deleted and jsonb_typeof(d.data->'serial') = 'number';
        v := jsonb_set(v, '{serial}', to_jsonb(s));
      end if;
    end if;
  elsif p_kind = 'payments' then
    if o.id is not null and not o.deleted then
      -- الدفعة المحفوظة: الموظف يرفق وصل فقط
      if v_role <> 'admin' and (v - 'files') is distinct from (o.data - 'files') then raise exception 'admin_only'; end if;
    end if;
    if o.id is null or o.deleted or (v->'alloc') is distinct from (o.data->'alloc') then
      if jsonb_typeof(v->'alloc') is distinct from 'object' then raise exception 'bad_data'; end if;
      for k, a in select e.key, (e.value #>> '{}')::numeric from jsonb_each(v->'alloc') e loop
        if a <= 0 then raise exception 'bad_data'; end if;
        select (d.data->>'total')::numeric into tot from invoices.docs d where d.kind = 'invoices' and d.id = k and not d.deleted;
        if tot is null then raise exception 'conflict'; end if;
        select coalesce(sum((d.data->'alloc'->>k)::numeric), 0) into paid from invoices.docs d where d.kind = 'payments' and not d.deleted and d.id <> p_id and d.data->'alloc' ? k;
        if paid + a > tot + 0.01 then raise exception 'overpaid'; end if;
      end loop;
    end if;
  end if;

  n := nextval('invoices.rev_seq');
  insert into invoices.docs(kind, id, data, rev, created_by, updated_by) values (p_kind, p_id, v, n, auth.uid(), auth.uid())
  on conflict (kind, id) do update set data = excluded.data, deleted = false, rev = excluded.rev, updated_by = excluded.updated_by, updated_at = now();
  insert into invoices.log(user_id, who, action, kind, doc_id, before, after)
    values (auth.uid(), (select name from invoices.staff where user_id = auth.uid()), case when o.id is null then 'add' when o.deleted then 'restore' else 'edit' end, p_kind, p_id, case when o.deleted then null else o.data end, v);
  return jsonb_build_object('rev', n, 'serial', v->'serial');
end $$;

create function public.invoices_del(p_kind text, p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare o invoices.docs;
begin
  if invoices.role() is distinct from 'admin' then raise exception 'admin_only'; end if;
  perform pg_advisory_xact_lock(hashtext('invoices.docs'));
  select * into o from invoices.docs where kind = p_kind and id = p_id and not deleted;
  if o.id is null then return; end if;
  if p_kind = 'invoices' and exists (select 1 from invoices.docs d where d.kind = 'payments' and not d.deleted and d.data->'alloc' ? p_id) then raise exception 'has_payments'; end if;
  update invoices.docs set deleted = true, rev = nextval('invoices.rev_seq'), updated_by = auth.uid(), updated_at = now() where kind = p_kind and id = p_id;
  insert into invoices.log(user_id, who, action, kind, doc_id, before) values (auth.uid(), (select name from invoices.staff where user_id = auth.uid()), 'delete', p_kind, p_id, o.data);
end $$;

create function public.invoices_log(p_limit int default 100) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if invoices.role() is distinct from 'admin' then raise exception 'admin_only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'who', l.who, 'action', l.action, 'kind', l.kind,
      'serial', coalesce(l.after, l.before)->'serial', 'supplier', coalesce(l.after, l.before)->'supplier', 'amount', coalesce(coalesce(l.after, l.before)->'total', coalesce(l.after, l.before)->'amount'),
      'was', coalesce(l.before->'total', l.before->'amount')) order by l.id desc)
    from (select * from invoices.log order by id desc limit least(greatest(p_limit, 1), 500)) l), '[]');
end $$;

create function public.invoices_staff_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if invoices.role() is distinct from 'admin' then raise exception 'admin_only'; end if;
  return (select jsonb_agg(jsonb_build_object('id', s.user_id, 'username', s.username, 'name', s.name, 'role', s.role, 'active', s.active) order by s.role, s.created_at) from invoices.staff s);
end $$;

revoke all on function public.invoices_me(), public.invoices_pull(bigint), public.invoices_put(text,text,jsonb,bigint), public.invoices_del(text,text), public.invoices_log(int), public.invoices_staff_list() from public, anon;
grant execute on function public.invoices_me(), public.invoices_pull(bigint), public.invoices_put(text,text,jsonb,bigint), public.invoices_del(text,text), public.invoices_log(int), public.invoices_staff_list() to authenticated;

-- للدالة invoices-staff فقط (مفتاح السيرفر)
create function public.invoices_admin_setup(p_code text, p_user uuid, p_username text, p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from invoices.setup where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  if not found then raise exception 'bad_code'; end if;
  insert into invoices.staff(user_id, username, name, role) values (p_user, p_username, p_name, 'admin');
end $$;
create function public.invoices_admin_check(p_code text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from invoices.setup where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')) $$;
create function public.invoices_admin_role(p_user uuid) returns text language sql stable security definer set search_path = '' as
$$ select role from invoices.staff where user_id = p_user and active $$;
create function public.invoices_admin_add(p_user uuid, p_username text, p_name text) returns void language sql security definer set search_path = '' as
$$ insert into invoices.staff(user_id, username, name) values (p_user, p_username, p_name) $$;
create function public.invoices_admin_active(p_user uuid, p_active boolean) returns boolean language sql security definer set search_path = '' as
$$ with u as (update invoices.staff set active = p_active where user_id = p_user and role = 'staff' returning 1) select exists(select 1 from u) $$;
create function public.invoices_admin_isstaff(p_user uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from invoices.staff where user_id = p_user) $$;
revoke all on function public.invoices_admin_setup(text,uuid,text,text), public.invoices_admin_check(text), public.invoices_admin_role(uuid), public.invoices_admin_add(uuid,text,text), public.invoices_admin_active(uuid,boolean), public.invoices_admin_isstaff(uuid) from public, anon, authenticated;
grant execute on function public.invoices_admin_setup(text,uuid,text,text), public.invoices_admin_check(text), public.invoices_admin_role(uuid), public.invoices_admin_add(uuid,text,text), public.invoices_admin_active(uuid,boolean), public.invoices_admin_isstaff(uuid) to service_role;

-- صور القوائم والوصولات: خاصة
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values ('invoices', 'invoices', false, 5242880, array['image/jpeg']);
create policy "invoices staff read" on storage.objects for select to authenticated using (bucket_id = 'invoices' and (select invoices.role()) is not null);
create policy "invoices staff upload" on storage.objects for insert to authenticated with check (bucket_id = 'invoices' and (select invoices.role()) is not null);
create policy "invoices admin delete" on storage.objects for delete to authenticated using (bucket_id = 'invoices' and (select invoices.role()) = 'admin');
