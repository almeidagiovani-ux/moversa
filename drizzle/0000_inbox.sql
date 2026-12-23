CREATE TYPE contact_status AS ENUM ('new','serving','closed');
--> statement-breakpoint
CREATE TABLE contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone varchar(14) NOT NULL UNIQUE CHECK (phone ~ '^\+55[1-9][0-9](9[0-9]{8}|[2-5][0-9]{7})$'),
  name varchar(80) NOT NULL CHECK (length(trim(name)) >= 2),
  status contact_status NOT NULL DEFAULT 'new',
  last_read integer NOT NULL DEFAULT 0 CHECK (last_read >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE messages (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  contact_id uuid NOT NULL REFERENCES contacts(id),
  text text NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 2000),
  side varchar(6) NOT NULL CHECK (side IN ('client','agent')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE INDEX messages_thread ON messages(contact_id,id);
