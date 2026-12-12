-- Custom SQL migration: add dedicated `records:delete` permission and grant it
-- exclusively to existing Administrator (`admin`) system role(s).
-- Non-admin roles remain without `records:delete` by default.

INSERT INTO "permissions" ("code", "module", "name", "description")
VALUES (
  'records:delete',
  'security',
  'Excluir registros do sistema',
  'Exibe o botão de exclusão e permite apagar permanentemente registros criados por usuários em todos os módulos. Pode ser desabilitada a qualquer momento para evitar exclusões acidentais.'
)
ON CONFLICT ("code") DO UPDATE
SET
  "module" = EXCLUDED."module",
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description";
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT "r"."id", "p"."id"
FROM "roles" AS "r"
INNER JOIN "permissions" AS "p" ON "p"."code" = 'records:delete'
WHERE "r"."slug" = 'admin'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
