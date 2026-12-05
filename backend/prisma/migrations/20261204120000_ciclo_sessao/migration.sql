CREATE TYPE "StatusSessao" AS ENUM ('AGENDADA', 'EM_ANDAMENTO', 'PAUSADA', 'FINALIZADA');

ALTER TABLE "consulta"
    ADD COLUMN "status_sessao" "StatusSessao" NOT NULL DEFAULT 'AGENDADA',
    ADD COLUMN "iniciada_em" TIMESTAMP(6),
    ADD COLUMN "pausada_em" TIMESTAMP(6),
    ADD COLUMN "finalizada_em" TIMESTAMP(6),
    ADD COLUMN "pausa_acumulada_ms" DOUBLE PRECISION NOT NULL DEFAULT 0,
    ADD COLUMN "extensao_minutos" INTEGER NOT NULL DEFAULT 0;

-- Preserva o histórico anterior à adoção do início manual.
UPDATE "consulta"
SET "status_sessao" = 'FINALIZADA', "iniciada_em" = "inicio", "finalizada_em" = "fim"
WHERE "fim" < (CURRENT_TIMESTAMP AT TIME ZONE 'UTC');

CREATE UNIQUE INDEX "consulta_psicologo_sessao_aberta_key"
ON "consulta" ("id_psicologo")
WHERE "status_sessao" IN ('EM_ANDAMENTO', 'PAUSADA');

ALTER TABLE "consulta" ADD CONSTRAINT "consulta_pausa_nao_negativa" CHECK ("pausa_acumulada_ms" >= 0);
