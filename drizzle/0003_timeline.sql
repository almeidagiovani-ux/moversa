ALTER TABLE client_sheets ADD COLUMN qualification jsonb;
--> statement-breakpoint
CREATE TABLE timeline_events (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 contact_id uuid NOT NULL REFERENCES contacts(id),
 kind text NOT NULL CHECK(kind IN ('client','hocus','qualification','plan','draft','automation','decision','human')),
 payload jsonb NOT NULL DEFAULT '{}',
 actor text NOT NULL CHECK(actor IN ('ia','humano')),
 message_id integer REFERENCES messages(id),
 recorded boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE INDEX timeline_thread ON timeline_events(contact_id,id DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX timeline_one_decision ON timeline_events(contact_id,(payload->>'proposal')) WHERE kind='decision';
--> statement-breakpoint
CREATE UNIQUE INDEX timeline_client_message ON timeline_events(message_id) WHERE kind='client';
--> statement-breakpoint
CREATE FUNCTION append_client_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO timeline_events(contact_id,kind,actor,message_id,created_at)
 VALUES(NEW.contact_id,'client','humano',NEW.id,NEW.created_at);
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER client_event AFTER INSERT ON messages FOR EACH ROW WHEN (NEW.side='client') EXECUTE FUNCTION append_client_event();
--> statement-breakpoint
INSERT INTO timeline_events(contact_id,kind,actor,message_id,created_at)
 SELECT contact_id,'client','humano',id,created_at FROM messages WHERE side='client' ORDER BY id;
--> statement-breakpoint
CREATE FUNCTION reject_event_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Histórico somente para inclusão';
END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_events BEFORE UPDATE OR DELETE OR TRUNCATE ON timeline_events FOR EACH STATEMENT EXECUTE FUNCTION reject_event_change();
