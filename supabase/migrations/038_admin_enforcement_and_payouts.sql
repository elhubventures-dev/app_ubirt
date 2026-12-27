-- Section 3: Admin enforcement (warned, content_hidden, user_suspended) & withdrawal mark-paid support.

alter table public.posts
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_reason text;

alter table public.comments
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_at timestamptz;

alter table public.profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspension_reason text,
  add column if not exists warning_count int not null default 0;

-- Allow 'paid' status on withdrawal_requests in addition to pending/approved/rejected
do $$
begin
  alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_status_check;
  alter table public.withdrawal_requests
    add constraint withdrawal_requests_status_check
    check (status in ('pending', 'approved', 'paid', 'rejected'));
exception when others then
  null;
end $$;

alter table public.withdrawal_requests
  add column if not exists paid_at timestamptz;

-- Upgrade review_report RPC to actually enforce warned, content_hidden, and user_suspended
create or replace function public.review_report(
  p_report_id uuid,
  p_status text,
  p_resolution_note text default null,
  p_action_taken text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports%rowtype;
  v_action text;
  v_target_user_id uuid;
  v_note text := nullif(trim(coalesce(p_resolution_note, '')), '');
begin
  if not public.is_app_admin() then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('reviewed', 'dismissed') then
    raise exception 'Invalid status';
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    raise exception 'Report not found';
  end if;

  v_action := coalesce(
    nullif(trim(coalesce(p_action_taken, '')), ''),
    case when p_status = 'dismissed' then 'dismissed' else 'none' end
  );
  if v_action not in ('none', 'warned', 'content_hidden', 'user_suspended', 'dismissed') then
    raise exception 'Invalid action_taken value';
  end if;

  -- Resolve owner of the reported target
  if v_report.target_type = 'post' then
    select user_id into v_target_user_id from public.posts where id = v_report.target_id;
  elsif v_report.target_type = 'comment' then
    select user_id into v_target_user_id from public.comments where id = v_report.target_id;
  elsif v_report.target_type in ('user', 'profile') then
    v_target_user_id := v_report.target_id;
  end if;

  -- Execute enforcement action
  if v_action = 'content_hidden' then
    if v_report.target_type = 'post' then
      update public.posts
      set is_hidden = true, hidden_at = now(), hidden_reason = coalesce(v_note, v_report.reason)
      where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      update public.comments
      set is_hidden = true, hidden_at = now()
      where id = v_report.target_id;
    end if;
    if v_target_user_id is not null then
      perform public.create_notification(
        v_target_user_id, 'system',
        'Moderation notice: Your ' || v_report.target_type || ' was hidden for violating community guidelines.' ||
          case when v_note is not null then ' Note: ' || v_note else '' end,
        auth.uid(), null, null
      );
    end if;
  elsif v_action = 'warned' then
    if v_target_user_id is not null then
      update public.profiles
      set warning_count = coalesce(warning_count, 0) + 1
      where id = v_target_user_id;

      perform public.create_notification(
        v_target_user_id, 'system',
        'Account warning issued by moderation: ' || coalesce(v_note, v_report.reason),
        auth.uid(), null, null
      );
    end if;
  elsif v_action = 'user_suspended' then
    if v_target_user_id is not null then
      update public.profiles
      set suspended_at = now(), suspension_reason = coalesce(v_note, v_report.reason)
      where id = v_target_user_id;

      perform public.create_notification(
        v_target_user_id, 'system',
        'Your account has been suspended by moderation: ' || coalesce(v_note, v_report.reason),
        auth.uid(), null, null
      );
    end if;
  end if;

  update public.reports
  set
    status = p_status,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    resolution_note = v_note,
    action_taken = v_action
  where id = p_report_id;

  return true;
end;
$$;

grant execute on function public.review_report(uuid, text, text, text) to authenticated;
