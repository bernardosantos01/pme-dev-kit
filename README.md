# PME-dev-kit

Base reutilizável para plataformas internas de PME: um **núcleo comum**, **módulos** que se ligam por cliente e uma **pasta de configuração por cliente**. Este PoC traz os módulos **Pessoas**, **Férias** e **Despesas**, e prova que várias pessoas conseguem trabalhar ao mesmo tempo sem se pisarem.

![Conflito de edição](docs/capturas/3-conflito.png)

## Arrancar em 5 minutos

Precisa de Node.js 22+ e Docker.

```bash
cp .env.example .env                 # e preencha AUTH_SECRET: openssl rand -base64 32
docker compose up -d                 # PostgreSQL + Mailpit (emails em http://localhost:8025)
npm install
npm run db:migrar
npm run db:semear                    # equipa de demonstração
npm run dev                          # http://localhost:3000
```

No ecrã de login escolha um utilizador (modo demonstração). Para ver a edição em simultâneo, abra **outra janela privada** com outro utilizador, por exemplo:

| Utilizador | Perfil | Para experimentar |
| --- | --- | --- |
| Marta Admin | Administrador | Tudo, incluindo perfis e histórico |
| Rita Sousa | Recursos Humanos | Editar fichas, aprovar férias de todos |
| Fernando Lopes | Financeiro | Aprovar despesas acima do limite, marcar como pagas |
| Gonçalo Pereira | Gestor (Operações) | Aprovar férias e despesas da sua equipa |
| Ana Costa | Colaboradora | Pedir férias, submeter despesas |

### Mudar de cliente

```bash
CLIENT=oficina npm run db:semear && CLIENT=oficina npm run dev
```

O cliente `oficina` tem outra cor, chama "Equipa" às pessoas e "Ausências" às férias, não tem o módulo de despesas, tem campos próprios (carta de condução, certificação A/C), 25 dias de férias e o feriado de São João.

## Como está organizado

```
clients/          uma pasta por cliente: config.ts (módulos, termos, tema, perfis, campos, regras)
  _template/      ponto de partida para um cliente novo
src/core/         núcleo: login, permissões, histórico, tempo real, presença, notificações, UI
src/modules/      um módulo por pasta: schema.ts, service.ts (regras), actions.ts, componentes
src/app/          páginas (Next.js App Router); cada página chama o serviço do módulo
drizzle/          migrações SQL versionadas
tests/            testes das regras de negócio (Vitest, base de dados real)
e2e/              testes com dois browsers em simultâneo (Playwright)
scripts/          migrar, semear, simular muitos utilizadores
```

Regras que o código segue:

- **Toda a escrita passa pela camada de serviço** (`src/modules/*/service.ts`): verifica permissões no servidor, valida com Zod, grava numa transação, regista o histórico e avisa os outros utilizadores.
- **Bloqueio otimista:** cada registo tem `versao`. Gravar com uma versão antiga não sobrescreve nada; o utilizador vê quem mudou o quê e decide.
- **Histórico só de acrescentar:** um trigger no PostgreSQL impede alterar ou apagar linhas de `historico`.
- **Tempo real que escala:** as alterações são avisadas com `pg_notify`; cada instância da aplicação tem uma única ligação `LISTEN` e reenvia por Server-Sent Events aos browsers. Várias instâncias atrás de um balanceador recebem todas os mesmos eventos.
- **Regras críticas na base de dados:** pedidos de férias sobrepostos são impedidos por uma restrição `EXCLUDE`; o saldo de férias é verificado com a ficha da pessoa bloqueada (`FOR UPDATE`), por isso pedidos simultâneos nunca ultrapassam o saldo.

## Adaptar a um cliente novo

1. Copie `clients/_template` para `clients/<cliente>/` e edite `config.ts`.
2. Acrescente-o em `clients/index.ts`.
3. Arranque com `CLIENT=<cliente>`. Uma configuração inválida falha logo no arranque, com a lista de erros.

A ordem de preferência para acomodar um pedido de um cliente é: configuração → campo extra → código próprio na pasta do cliente → mudar o núcleo.

## Notificações

Sempre existe o sino dentro da plataforma (em tempo real). Canais externos configuram-se por cliente em `notificacoes.canais`:

- `email` (SMTP; em desenvolvimento vai para o Mailpit),
- `webhook` com formato `teams` (Adaptive Card para um webhook da app Workflows), `slack` ou `generico`. O URL vem de uma variável de ambiente, nunca do código.

## Login

- **Demonstração** (`DEMO_LOGIN=true`): escolher um utilizador, sem palavra-passe. Nunca ativar numa instalação real.
- **Microsoft Entra ID**: preencha as variáveis `AUTH_MICROSOFT_ENTRA_ID_*` do `.env.example`. Uma conta Azure gratuita chega para testar. No primeiro login a pessoa é criada com o perfil por omissão do cliente.

## Testes

```bash
npm test                              # regras de negócio, incluindo corridas entre pedidos simultâneos
npm run build && npm start            # noutro terminal, depois:
npx playwright install chromium && npm run db:semear && npx playwright test   # dois browsers ao mesmo tempo
npm run simular                       # muitos utilizadores virtuais em simultâneo, com verificação no fim
```

## Publicar no Azure

Tudo corre a partir do GitHub Actions (`.github/workflows/deploy.yml`); nada precisa de correr no seu computador.

1. **Uma vez por subscrição**, no Azure Cloud Shell (Bash), com o ficheiro `infra/bootstrap/ligar-github-azure.sh`:
   `bash ligar-github-azure.sh <dono>/pme-dev-kit`
   Cria o armazenamento do estado do Terraform e uma identidade com login por OIDC (sem palavras-passe no GitHub), e mostra 5 valores.
2. Esses valores vão para **variáveis** do repositório (Settings > Secrets and variables > Actions > Variables): `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `TFSTATE_RG`, `TFSTATE_ACCOUNT`. Opcional: `CLIENTE` (por omissão `demo`).
3. Cada push para `main` corre os testes, o `terraform plan/apply` (`infra/`), constrói a imagem (`Dockerfile`) e publica-a. Os pull requests só correm testes e o `plan`.

O que é criado por cliente (`infra/clientes/<cliente>.tfvars`): Azure Container Apps (escala de 0 a 3 réplicas) com um Container Registry Basic, PostgreSQL Flexible Server B1ms (16, com `btree_gist`), Application Insights. As migrações correm no arranque da aplicação. Para um cliente real, use `login_demo = false` e configure o Entra ID.

## Fora do âmbito do PoC

Importação de Excel, anexos (recibos) nas despesas e o ecrã de administração da configuração. Estão no plano técnico, para as próximas fases.
