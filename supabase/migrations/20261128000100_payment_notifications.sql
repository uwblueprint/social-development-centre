-- Payment notifications for the bell and the email alerts (20261128000000_admin_notifications.sql), written
-- by triggers on the payments tables, so the PayPal webhook (src/features/payments/webhook.ts) needs no
-- changes. As with joins, a notification never stops the write it comes from.
--
--   what happens                              table, change                         notification
--   a member's payment comes in               payments insert, kind payment          paymentReceived
--   a payment nobody's matched to             payments insert, no person_id          paymentUnmatched
--     an admin assigns it                     payments update, person_id set         paymentUnmatched closed
--   a refund or a reversal                    payments insert, kind refund/reversal  refunds
--   a card is declined (PayPal retries)       subscriptions, failed_attempts goes up paymentDeclined
--   payments stop (suspended)                 subscriptions, status to suspended     paymentsStopped
--
-- Not written here: cancels and pausesOrTierChanges. Cancelling stops payment but keeps the membership
-- (27 Nov 2026), so "cancelled their membership" needs new wording first; pauses and tier changes
-- don't exist yet.

create function public.notify_payment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  begin
    if tg_op = 'UPDATE' then
      -- Matched by an admin: the "not matched" notification has nothing left to do.
      if old.person_id is null and new.person_id is not null then
        update public.admin_notifications set done_at = coalesce(done_at, now())
        where group_key = 'paymentUnmatched:' || new.id;
      end if;
    elsif new.kind = 'payment' and new.person_id is null then
      perform public.notify_admins('paymentUnmatched', 'paymentUnmatched:' || new.id,
        jsonb_build_object('amount', new.amount_cents, 'paymentId', new.id));
    elsif new.kind = 'payment' then
      perform public.notify_admins('paymentReceived', 'paymentReceived:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id), 'amount', new.amount_cents));
    elsif new.person_id is not null then
      perform public.notify_admins('refunds', 'refunds:' || new.id,
        jsonb_build_object('person', public.notification_person(new.person_id),
          'amount', abs(new.amount_cents), 'kind', new.kind));
    end if;
  exception when others then
    raise warning 'notify_payment failed for payment %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create trigger notify_payment after insert or update of person_id on public.payments
for each row execute function public.notify_payment();

-- A declined card counts each attempt once (the webhook raises failed_attempts by one each time); payments
-- stopping is each move into suspended. Subscriptions nobody's matched to a member have no one to name.
create function public.notify_subscription()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.person_id is null then
    return new;
  end if;
  begin
    if new.status = 'suspended' and old.status is distinct from 'suspended' then
      perform public.notify_admins('paymentsStopped',
        'paymentsStopped:' || new.id || ':' || new.failed_attempts || ':' || extract(epoch from now())::bigint,
        jsonb_build_object('person', public.notification_person(new.person_id)));
    elsif new.status = 'payment_problem' and new.failed_attempts > old.failed_attempts then
      perform public.notify_admins('paymentDeclined', 'paymentDeclined:' || new.id || ':' || new.failed_attempts,
        jsonb_build_object('person', public.notification_person(new.person_id)));
    end if;
  exception when others then
    raise warning 'notify_subscription failed for subscription %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create trigger notify_subscription after update of status, failed_attempts on public.subscriptions
for each row execute function public.notify_subscription();

revoke execute on function public.notify_payment() from public, anon, authenticated;
revoke execute on function public.notify_subscription() from public, anon, authenticated;
