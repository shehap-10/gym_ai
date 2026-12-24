ALTER TYPE "public"."user_role" ADD VALUE 'TRAINER' BEFORE 'MEMBER';--> statement-breakpoint
CREATE TABLE "gate_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"gate_actor_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"membership_status" "membership_status" NOT NULL,
	"plan_name" text NOT NULL,
	"checked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_check_ins_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "gate_check_ins" ADD CONSTRAINT "gate_check_ins_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "gate_check_ins" ADD CONSTRAINT "gate_check_ins_gate_actor_id_users_id_fk" FOREIGN KEY ("gate_actor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "gate_check_ins_member_checked_in_at_idx" ON "gate_check_ins" USING btree ("member_id","checked_in_at");