ALTER TABLE "warehouse_case_models" ADD COLUMN "height_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD COLUMN "length_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD COLUMN "width_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "height_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "length_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "width_cm" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_height_cm_check" CHECK ("warehouse_case_models"."height_cm" is null or "warehouse_case_models"."height_cm" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_length_cm_check" CHECK ("warehouse_case_models"."length_cm" is null or "warehouse_case_models"."length_cm" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_width_cm_check" CHECK ("warehouse_case_models"."width_cm" is null or "warehouse_case_models"."width_cm" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_height_cm_check" CHECK ("warehouse_item_models"."height_cm" is null or "warehouse_item_models"."height_cm" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_length_cm_check" CHECK ("warehouse_item_models"."length_cm" is null or "warehouse_item_models"."length_cm" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_width_cm_check" CHECK ("warehouse_item_models"."width_cm" is null or "warehouse_item_models"."width_cm" > 0);