ALTER TABLE contacts ADD COLUMN waiting_since timestamptz;
--> statement-breakpoint
UPDATE contacts c
SET waiting_since = (
  SELECT created_at FROM messages
  WHERE contact_id = c.id AND side = 'client' AND id > COALESCE((
    SELECT max(id) FROM messages WHERE contact_id = c.id AND side = 'agent'
  ),0)
  ORDER BY id LIMIT 1
)
WHERE c.status <> 'closed';
