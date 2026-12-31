-- سجل القراءة التلقائية: للحد اليومي ولحساب الكلفة
create table invoices.reads(
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid, pages int not null, result text, tokens_in int, tokens_out int);
create index reads_at on invoices.reads(at);
alter table invoices.reads enable row level security;

-- المحاولات اللي ما وصلت للقراءة (مفتاح غلط، رصيد، زحمة) ما تنحسب من الحد
create function public.invoices_admin_read_claim(p_user uuid, p_pages int, p_limit int) returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  perform pg_advisory_xact_lock(hashtext('invoices.reads'));
  if (select count(*) from invoices.reads where at >= date_trunc('day', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad'
      and coalesce(result, '') not in ('bad_key', 'no_credit', 'busy')) >= p_limit then return null; end if;
  insert into invoices.reads(user_id, pages) values (p_user, p_pages) returning id into v;
  return v;
end $$;
create function public.invoices_admin_read_done(p_id bigint, p_result text, p_in int, p_out int) returns void language sql security definer set search_path = '' as
$$ update invoices.reads set result = p_result, tokens_in = p_in, tokens_out = p_out where id = p_id $$;
revoke all on function public.invoices_admin_read_claim(uuid,int,int), public.invoices_admin_read_done(bigint,text,int,int) from public, anon, authenticated;
grant execute on function public.invoices_admin_read_claim(uuid,int,int), public.invoices_admin_read_done(bigint,text,int,int) to service_role;
