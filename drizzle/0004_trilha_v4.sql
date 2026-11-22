CREATE TABLE "access_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"requested_by_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"class_id" uuid,
	"date" date NOT NULL,
	"end_date" date,
	"title" text NOT NULL,
	"kind" text DEFAULT 'evento' NOT NULL,
	"visible_to_families" boolean DEFAULT true NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_by_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "must_change_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_requests_school_idx" ON "access_requests" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "calendar_school_date_idx" ON "calendar_events" USING btree ("school_id","date");--> statement-breakpoint
CREATE INDEX "calendar_class_idx" ON "calendar_events" USING btree ("class_id");--> statement-breakpoint
-- Notas de 0 a 10 como padrão: conceitos viram notas (ND 4,0 · ED 6,0 · D 7,5 · PD 9,5)
UPDATE "grades" g SET "score" = CASE g."concept" WHEN 'ND' THEN 4.0 WHEN 'ED' THEN 6.0 WHEN 'D' THEN 7.5 WHEN 'PD' THEN 9.5 END, "concept" = NULL
FROM "grade_items" gi WHERE gi."id" = g."grade_item_id" AND gi."kind" = 'concept' AND g."concept" IN ('ND', 'ED', 'D', 'PD');
--> statement-breakpoint
UPDATE "grade_items" SET "kind" = 'numeric', "max_score" = 10 WHERE "kind" = 'concept';
--> statement-breakpoint
UPDATE "schools" SET "evaluation_model" = 'numeric' WHERE "evaluation_model" = 'concept';
