-- One link per (from, relation, to) triple. Remove older duplicates first,
-- keeping the oldest row, so the unique index applies to existing stores too.

DELETE FROM links
WHERE EXISTS (
  SELECT 1
  FROM links AS older
  WHERE older.from_entity = links.from_entity
    AND older.relation = links.relation
    AND older.to_entity = links.to_entity
    AND (
      older.created_at < links.created_at
      OR (older.created_at = links.created_at AND older.id < links.id)
    )
);

CREATE UNIQUE INDEX links_unique ON links (from_entity, relation, to_entity);
