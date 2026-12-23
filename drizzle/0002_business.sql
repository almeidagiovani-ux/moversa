CREATE TABLE client_sheets (
 contact_id uuid PRIMARY KEY REFERENCES contacts(id),
 revision integer NOT NULL DEFAULT 0,
 report jsonb
);
--> statement-breakpoint
CREATE TABLE facts (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 contact_id uuid NOT NULL REFERENCES contacts(id),
 field text NOT NULL CHECK(field IN ('intencao','investimento','prazo','proximo_passo','resumo')),
 value text NOT NULL CHECK(length(trim(value)) BETWEEN 1 AND 460),
 category text CHECK(category IN ('orcamento','medicao','andamento','pos_venda','outro')),
 message_id integer NOT NULL REFERENCES messages(id),
 origin text NOT NULL CHECK(origin IN ('humano','ia')),
 state text NOT NULL CHECK(state IN ('current','pending','previous','dismissed')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 superseded_by integer REFERENCES facts(id),
 CHECK ((field='intencao')=(category IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX facts_active ON facts(contact_id,field,state) WHERE state IN ('current','pending');
--> statement-breakpoint
CREATE INDEX facts_history ON facts(contact_id,id DESC);
--> statement-breakpoint
CREATE TABLE deals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contact_id uuid NOT NULL REFERENCES contacts(id),
 stage text NOT NULL DEFAULT 'Lead' CHECK(stage IN ('Lead','Qualificado','Medição','Proposta','Ganho','Perdido')),
 stage_since timestamptz NOT NULL DEFAULT clock_timestamp(),
 lost_reason varchar(110),
 facts jsonb NOT NULL,
 CHECK(CASE WHEN stage='Perdido' THEN lost_reason IS NOT NULL AND length(trim(lost_reason))>0 ELSE lost_reason IS NULL END)
);
--> statement-breakpoint
CREATE UNIQUE INDEX deals_one_open ON deals(contact_id) WHERE stage NOT IN ('Ganho','Perdido');
