-- O histórico é só de acrescentar: ninguém (nem a aplicação) pode alterar ou apagar linhas.
CREATE OR REPLACE FUNCTION historico_imutavel() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'O histórico não pode ser alterado nem apagado';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER historico_sem_update_delete
  BEFORE UPDATE OR DELETE ON historico
  FOR EACH ROW EXECUTE FUNCTION historico_imutavel();
--> statement-breakpoint
-- Garante que uma pessoa não tem dois pedidos ativos sobrepostos, mesmo com pedidos em simultâneo.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE pedidos_ferias ADD CONSTRAINT pedidos_ferias_sem_sobreposicao
  EXCLUDE USING gist (pessoa_id WITH =, daterange(inicio, fim, '[]') WITH &&)
  WHERE (estado IN ('pendente', 'aprovado'));
--> statement-breakpoint
ALTER TABLE pedidos_ferias ADD CONSTRAINT pedidos_ferias_datas CHECK (fim >= inicio);
--> statement-breakpoint
ALTER TABLE despesas ADD CONSTRAINT despesas_valor_positivo CHECK (valor_centimos > 0);
