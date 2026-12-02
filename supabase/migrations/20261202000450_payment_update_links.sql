-- A link a member can open, without signing in, to fix a failed PayPal payment (/update-payment/<token>).
-- Members don't sign in, so an admin copies it from People and sends it to them.
--
-- Its own token, one per subscription, not people.unsubscribe_token: that one also opens the cancel and
-- unsubscribe pages, and this link is meant to be passed on by an admin. The page only shows the payment's
-- status, links to PayPal, and resumes a subscription paused after two failed payments. Admins read the
-- token through the existing "Admins and the member see subscriptions" policy; the page reads it with the
-- secret key.

alter table public.subscriptions add column update_token uuid not null default gen_random_uuid();
create unique index subscriptions_update_token on public.subscriptions (update_token);
