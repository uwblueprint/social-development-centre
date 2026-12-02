-- The page where a signed-in member picked their own tier (/tiers) is gone: members don't sign in. Its three
-- functions stayed callable by any signed-in user, so a member with no tier could give themselves one
-- without paying. Nobody calls them now.
revoke execute on function public.choose_tier(uuid), public.list_offered_tiers(), public.my_tier_id()
from public, anon, authenticated;
