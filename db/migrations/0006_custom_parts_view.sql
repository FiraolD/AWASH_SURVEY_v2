CREATE OR REPLACE VIEW v_custom_items_unmatched AS
SELECT
  nullif(btrim(ri.names->>'en'), '') AS en,
  nullif(btrim(ri.names->>'am'), '') AS am,
  count(*)::int AS times_used,
  max(ri.created_at) AS last_used
FROM report_items ri
WHERE ri.part_id IS NULL
  AND (
    coalesce(btrim(ri.names->>'en'), '') <> ''
    OR coalesce(btrim(ri.names->>'am'), '') <> ''
  )
GROUP BY 1, 2
ORDER BY times_used DESC, last_used DESC;
