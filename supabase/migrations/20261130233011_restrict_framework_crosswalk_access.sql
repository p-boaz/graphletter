-- This shared catalog is read through the authenticated application route.
-- Explicit revocation is required because public-schema default grants survive
-- view recreation unless the new object is restricted again.
REVOKE ALL ON public.framework_crosswalk FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.framework_crosswalk TO service_role;
