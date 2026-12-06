BEGIN;
LOCK TABLE public.avatars IN SHARE ROW EXCLUSIVE MODE;

-- For existing duplicates, keep the most recently uploaded active avatar.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY user_id ORDER BY created_at DESC NULLS LAST, id DESC
  ) AS position
  FROM public.avatars
  WHERE is_current
)
UPDATE public.avatars a
SET is_current = false
FROM ranked r
WHERE r.id = a.id AND r.position > 1;

CREATE UNIQUE INDEX IF NOT EXISTS avatars_one_current_per_user
  ON public.avatars (user_id) WHERE is_current;
COMMIT;
