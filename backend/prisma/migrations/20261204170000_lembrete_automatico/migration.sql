CREATE TYPE "StatusLembrete" AS ENUM ('PENDENTE', 'ENVIANDO', 'ENVIADO', 'FALHOU');

ALTER TABLE "consulta"
    ADD COLUMN "status_lembrete" "StatusLembrete" NOT NULL DEFAULT 'PENDENTE',
    ADD COLUMN "lembrete_tentado_em" TIMESTAMP(6),
    ADD COLUMN "lembrete_enviado_em" TIMESTAMP(6);

CREATE INDEX "consulta_status_sessao_status_lembrete_inicio_idx"
    ON "consulta"("status_sessao", "status_lembrete", "inicio");
