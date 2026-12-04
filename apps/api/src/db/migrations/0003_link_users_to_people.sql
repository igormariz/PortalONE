ALTER TABLE "users" ADD COLUMN "person_id" uuid;
--> statement-breakpoint
DO $$
DECLARE
  user_record RECORD;
  new_person_id uuid;
BEGIN
  FOR user_record IN
    SELECT id, name, email, is_active, created_at, updated_at
    FROM users
    WHERE person_id IS NULL
  LOOP
    INSERT INTO people (
      is_pf,
      is_pj,
      is_active,
      name,
      email,
      created_at,
      updated_at
    ) VALUES (
      true,
      false,
      user_record.is_active,
      user_record.name,
      user_record.email,
      user_record.created_at,
      user_record.updated_at
    )
    RETURNING id INTO new_person_id;

    UPDATE users
    SET person_id = new_person_id
    WHERE id = user_record.id;
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "person_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_person_id_unique" UNIQUE("person_id");
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "name";
