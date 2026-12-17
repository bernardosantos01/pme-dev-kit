CREATE TABLE "historico" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"tabela" text NOT NULL,
	"registo_id" uuid NOT NULL,
	"acao" text NOT NULL,
	"antes" jsonb,
	"depois" jsonb,
	"utilizador_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notificacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"utilizador_id" uuid NOT NULL,
	"evento" text NOT NULL,
	"titulo" text NOT NULL,
	"texto" text,
	"link" text,
	"lida" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presencas" (
	"utilizador_id" uuid NOT NULL,
	"recurso" text NOT NULL,
	"visto_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presencas_utilizador_id_recurso_pk" PRIMARY KEY("utilizador_id","recurso")
);
--> statement-breakpoint
CREATE TABLE "utilizadores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"atualizado_por" uuid,
	"email" text NOT NULL,
	"nome" text NOT NULL,
	"perfil" text NOT NULL,
	"entra_oid" text,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "utilizadores_email_unique" UNIQUE("email"),
	CONSTRAINT "utilizadores_entra_oid_unique" UNIQUE("entra_oid")
);
--> statement-breakpoint
CREATE TABLE "despesas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"atualizado_por" uuid,
	"pessoa_id" uuid NOT NULL,
	"data" date NOT NULL,
	"categoria" text NOT NULL,
	"descricao" text NOT NULL,
	"valor_centimos" integer NOT NULL,
	"estado" text DEFAULT 'submetida' NOT NULL,
	"decidido_por" uuid,
	"decidido_em" timestamp with time zone,
	"comentario_decisao" text,
	"paga_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pedidos_ferias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"atualizado_por" uuid,
	"pessoa_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"inicio" date NOT NULL,
	"fim" date NOT NULL,
	"dias_uteis" integer NOT NULL,
	"estado" text DEFAULT 'pendente' NOT NULL,
	"observacoes" text,
	"decidido_por" uuid,
	"decidido_em" timestamp with time zone,
	"comentario_decisao" text
);
--> statement-breakpoint
CREATE TABLE "pessoas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"atualizado_por" uuid,
	"numero" integer GENERATED ALWAYS AS IDENTITY (sequence name "pessoas_numero_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"telefone" text,
	"cargo" text,
	"departamento" text,
	"gestor_id" uuid,
	"data_admissao" date,
	"dias_ferias_ano" integer,
	"utilizador_id" uuid,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "pessoas_numero_unique" UNIQUE("numero"),
	CONSTRAINT "pessoas_email_unique" UNIQUE("email"),
	CONSTRAINT "pessoas_utilizador_id_unique" UNIQUE("utilizador_id")
);
--> statement-breakpoint
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presencas" ADD CONSTRAINT "presencas_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_pessoa_id_pessoas_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_decidido_por_utilizadores_id_fk" FOREIGN KEY ("decidido_por") REFERENCES "public"."utilizadores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_ferias" ADD CONSTRAINT "pedidos_ferias_pessoa_id_pessoas_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos_ferias" ADD CONSTRAINT "pedidos_ferias_decidido_por_utilizadores_id_fk" FOREIGN KEY ("decidido_por") REFERENCES "public"."utilizadores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pessoas" ADD CONSTRAINT "pessoas_gestor_id_pessoas_id_fk" FOREIGN KEY ("gestor_id") REFERENCES "public"."pessoas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pessoas" ADD CONSTRAINT "pessoas_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "historico_registo_idx" ON "historico" USING btree ("tabela","registo_id");--> statement-breakpoint
CREATE INDEX "historico_data_idx" ON "historico" USING btree ("criado_em");--> statement-breakpoint
CREATE INDEX "notificacoes_utilizador_idx" ON "notificacoes" USING btree ("utilizador_id","lida");--> statement-breakpoint
CREATE INDEX "presencas_recurso_idx" ON "presencas" USING btree ("recurso");--> statement-breakpoint
CREATE INDEX "despesas_pessoa_idx" ON "despesas" USING btree ("pessoa_id","data");--> statement-breakpoint
CREATE INDEX "despesas_estado_idx" ON "despesas" USING btree ("estado");--> statement-breakpoint
CREATE INDEX "pedidos_ferias_pessoa_idx" ON "pedidos_ferias" USING btree ("pessoa_id","inicio");--> statement-breakpoint
CREATE INDEX "pedidos_ferias_estado_idx" ON "pedidos_ferias" USING btree ("estado");