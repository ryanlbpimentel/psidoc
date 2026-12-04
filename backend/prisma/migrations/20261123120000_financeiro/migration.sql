CREATE TYPE "StatusPagamento" AS ENUM ('PAGA', 'PENDENTE');
CREATE TYPE "FormaPagamento" AS ENUM ('DINHEIRO', 'PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'TRANSFERENCIA', 'BOLETO', 'OUTRO');

CREATE TABLE "pagamento" (
    "id_pagamento" SERIAL NOT NULL,
    "id_consulta" INTEGER NOT NULL,
    "forma_pagamento" "FormaPagamento" NOT NULL DEFAULT 'OUTRO',
    "status_pagamento" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "quantidade_parcelas" INTEGER NOT NULL DEFAULT 1,
    "data_pagamento" TIMESTAMP(6),
    CONSTRAINT "pagamento_pkey" PRIMARY KEY ("id_pagamento")
);

CREATE TABLE "pacote" (
    "id_pacote" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "quantidade_sessoes" INTEGER NOT NULL,
    "valor_total" DECIMAL(10,2) NOT NULL,
    CONSTRAINT "pacote_pkey" PRIMARY KEY ("id_pacote")
);

CREATE TABLE "pacote_paciente" (
    "id_pacote_paciente" SERIAL NOT NULL,
    "id_paciente" INTEGER NOT NULL,
    "id_pacote" INTEGER NOT NULL,
    "valor_total" DECIMAL(10,2) NOT NULL,
    "criado_em" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pacote_paciente_pkey" PRIMARY KEY ("id_pacote_paciente")
);

CREATE TABLE "parcela" (
    "id_parcela" SERIAL NOT NULL,
    "id_pacote_paciente" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "vencimento" DATE NOT NULL,
    "valor" DECIMAL(10,2) NOT NULL,
    "status" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "forma_pagamento" "FormaPagamento",
    "pago_em" TIMESTAMP(6),
    CONSTRAINT "parcela_pkey" PRIMARY KEY ("id_parcela")
);

ALTER TABLE "consulta"
    ADD COLUMN "valor_cobrado" DECIMAL(10,2) NOT NULL DEFAULT 200.00,
    ADD COLUMN "id_pacote_paciente" INTEGER;

CREATE UNIQUE INDEX "pagamento_id_consulta_key" ON "pagamento"("id_consulta");
CREATE INDEX "pacote_paciente_id_paciente_idx" ON "pacote_paciente"("id_paciente");
CREATE UNIQUE INDEX "parcela_id_pacote_paciente_numero_key" ON "parcela"("id_pacote_paciente", "numero");
CREATE INDEX "consulta_id_pacote_paciente_idx" ON "consulta"("id_pacote_paciente");

ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_id_consulta_fkey" FOREIGN KEY ("id_consulta") REFERENCES "consulta"("id_consulta") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pacote_paciente" ADD CONSTRAINT "pacote_paciente_id_paciente_fkey" FOREIGN KEY ("id_paciente") REFERENCES "paciente"("id_paciente") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pacote_paciente" ADD CONSTRAINT "pacote_paciente_id_pacote_fkey" FOREIGN KEY ("id_pacote") REFERENCES "pacote"("id_pacote") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "parcela" ADD CONSTRAINT "parcela_id_pacote_paciente_fkey" FOREIGN KEY ("id_pacote_paciente") REFERENCES "pacote_paciente"("id_pacote_paciente") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "consulta" ADD CONSTRAINT "consulta_id_pacote_paciente_fkey" FOREIGN KEY ("id_pacote_paciente") REFERENCES "pacote_paciente"("id_pacote_paciente") ON DELETE SET NULL ON UPDATE CASCADE;
