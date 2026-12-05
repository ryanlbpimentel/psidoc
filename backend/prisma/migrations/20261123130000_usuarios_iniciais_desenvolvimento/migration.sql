-- Contas locais de desenvolvimento. A senha compartilhada é PsidocDev@2026.
-- O hash é bcrypt (custo 10), compatível com o fluxo de login atual.

INSERT INTO "Usuario" (
    "nome",
    "email",
    "cpf",
    "telefone",
    "senha",
    "esta_ativo",
    "roles"
)
VALUES (
    'Gestor de Desenvolvimento',
    'gestor.dev@psidoc.com',
    '00000000001',
    '0000000000',
    '$2b$10$KhGpnENgqkFof9ffwctD8exlGf5tA0WPJYWQ8b0xL.kTrLCMDeW2q',
    TRUE,
    ARRAY['GESTOR']::"Role"[]
)
ON CONFLICT DO NOTHING;

INSERT INTO "Usuario" (
    "nome",
    "email",
    "cpf",
    "telefone",
    "senha",
    "esta_ativo",
    "roles"
)
VALUES (
    'Psicólogo de Desenvolvimento',
    'psicologo.dev@psidoc.com',
    '00000000002',
    '0000000000',
    '$2b$10$KhGpnENgqkFof9ffwctD8exlGf5tA0WPJYWQ8b0xL.kTrLCMDeW2q',
    TRUE,
    ARRAY['PSICOLOGO']::"Role"[]
)
ON CONFLICT DO NOTHING;

INSERT INTO "psicologo" ("id_usuario", "crp", "validado", "validado_em")
SELECT "id_usuario", '0000000', 'APROVADO', CURRENT_TIMESTAMP
FROM "Usuario"
WHERE "email" = 'psicologo.dev@psidoc.com'
  AND "roles" @> ARRAY['PSICOLOGO']::"Role"[]
ON CONFLICT ("id_usuario") DO NOTHING;
