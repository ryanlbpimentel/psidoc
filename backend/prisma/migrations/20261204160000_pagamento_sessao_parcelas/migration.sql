CREATE TYPE "StatusPagamentoSessao" AS ENUM ('PAGA', 'PENDENTE', 'PARCIALMENTE_PAGA');
CREATE TYPE "ModalidadeCobranca" AS ENUM ('UNICA', 'PARCELADA');

ALTER TABLE "pagamento" ALTER COLUMN "status_pagamento" DROP DEFAULT;
ALTER TABLE "pagamento" ALTER COLUMN "status_pagamento" TYPE "StatusPagamentoSessao"
    USING ("status_pagamento"::text::"StatusPagamentoSessao");
ALTER TABLE "pagamento" ALTER COLUMN "status_pagamento" SET DEFAULT 'PENDENTE';
ALTER TABLE "pagamento" ADD COLUMN "modalidade_cobranca" "ModalidadeCobranca" NOT NULL DEFAULT 'UNICA';

CREATE TABLE "parcela_sessao" (
    "id_parcela_sessao" SERIAL PRIMARY KEY,
    "id_pagamento" INTEGER NOT NULL REFERENCES "pagamento"("id_pagamento") ON DELETE CASCADE ON UPDATE CASCADE,
    "numero" INTEGER NOT NULL,
    "vencimento" DATE NOT NULL,
    "valor" DECIMAL(10,2) NOT NULL,
    "status" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "forma_pagamento" "FormaPagamento",
    "pago_em" TIMESTAMP(6),
    CONSTRAINT "parcela_sessao_valor_positivo" CHECK ("valor" > 0),
    CONSTRAINT "parcela_sessao_numero_positivo" CHECK ("numero" > 0),
    CONSTRAINT "parcela_sessao_baixa_valida" CHECK (
        ("status" = 'PAGA' AND "forma_pagamento" IS NOT NULL)
        OR ("status" = 'PENDENTE' AND "pago_em" IS NULL)
    )
);
CREATE UNIQUE INDEX "parcela_sessao_id_pagamento_numero_key" ON "parcela_sessao"("id_pagamento", "numero");
CREATE INDEX "parcela_sessao_status_pago_em_idx" ON "parcela_sessao"("status", "pago_em");

-- O histórico não informa se houve cobranças separadas. Preservar a cobrança
-- original como única evita inventar recebimentos ou vencimentos passados.
INSERT INTO "parcela_sessao" ("id_pagamento", "numero", "vencimento", "valor", "status", "forma_pagamento", "pago_em")
SELECT p."id_pagamento", 1, COALESCE(p."data_pagamento", c."inicio")::date, c."valor_cobrado",
       p."status_pagamento"::text::"StatusPagamento",
       CASE WHEN p."status_pagamento" = 'PAGA' THEN p."forma_pagamento" ELSE NULL END,
       CASE WHEN p."status_pagamento" = 'PAGA' THEN p."data_pagamento" ELSE NULL END
FROM "pagamento" p JOIN "consulta" c ON c."id_consulta" = p."id_consulta"
WHERE c."id_pacote_paciente" IS NULL AND c."valor_cobrado" > 0;
