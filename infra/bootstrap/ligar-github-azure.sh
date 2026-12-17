#!/usr/bin/env bash
# Prepara a subscrição Azure para o pipeline do GitHub. Corre uma vez, no Azure Cloud Shell (Bash):
#
#   bash ligar-github-azure.sh <dono>/<repositorio> [regiao]
#
# Cria (ou reutiliza):
#   - um Storage Account para o estado do Terraform (rg-pme-tfstate)
#   - uma identidade "github-pme-dev-kit" no Entra ID, com credenciais federadas (OIDC):
#     o GitHub Actions entra no Azure sem nenhuma palavra-passe guardada
#   - permissões: Contributor na subscrição e acesso ao estado do Terraform
# No fim mostra os valores a configurar como *variáveis* (não secretas) do repositório GitHub.
set -euo pipefail

REPO="${1:?Indique o repositório: bash ligar-github-azure.sh dono/repositorio}"
REGIAO="${2:-northeurope}"
NOME_APP="github-pme-dev-kit"
RG="rg-pme-tfstate"

SUB=$(az account show --query id -o tsv)
TENANT=$(az account show --query tenantId -o tsv)
SA="stpmetf$(echo "$SUB" | tr -d '-' | cut -c1-12)"
echo "Subscrição: $(az account show --query name -o tsv) ($SUB)"

echo "1/5 A registar os serviços Azure usados (pode demorar 1 a 2 minutos)…"
for p in Microsoft.App Microsoft.ContainerRegistry Microsoft.DBforPostgreSQL Microsoft.Insights Microsoft.OperationalInsights Microsoft.Storage; do
  az provider register --namespace "$p" --wait -o none
done

echo "2/5 Estado do Terraform: $SA"
az group show -n "$RG" -o none 2>/dev/null || az group create -n "$RG" -l "$REGIAO" -o none
if ! az storage account show -n "$SA" -g "$RG" -o none 2>/dev/null; then
  az storage account create -n "$SA" -g "$RG" -l "$REGIAO" --sku Standard_LRS --min-tls-version TLS1_2 \
    --allow-blob-public-access false -o none
fi
CHAVE=$(az storage account keys list -n "$SA" -g "$RG" --query '[0].value' -o tsv)
az storage container create -n tfstate --account-name "$SA" --account-key "$CHAVE" -o none
az storage account blob-service-properties update -n "$SA" -g "$RG" --enable-versioning true -o none

echo "3/5 Identidade do GitHub no Entra ID: $NOME_APP"
APP_ID=$(az ad app list --display-name "$NOME_APP" --query '[0].appId' -o tsv)
if [ -z "$APP_ID" ]; then
  APP_ID=$(az ad app create --display-name "$NOME_APP" --query appId -o tsv)
fi
az ad sp show --id "$APP_ID" -o none 2>/dev/null || az ad sp create --id "$APP_ID" -o none

echo "4/5 Credenciais federadas (branch main e pull requests de $REPO)"
criar_federada() {
  local nome="$1" sujeito="$2"
  if ! az ad app federated-credential list --id "$APP_ID" --query "[?name=='$nome']" -o tsv | grep -q .; then
    az ad app federated-credential create --id "$APP_ID" -o none --parameters "{
      \"name\": \"$nome\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"$sujeito\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }"
  fi
}
# O GitHub pode apresentar o sujeito com os ids imutáveis (dono@id/repo@id). Passe-o como 3.º argumento,
# por exemplo bernardosantos01@65138478/pme-dev-kit@1500941165; por omissão usa o nome simples.
SUJEITO="${3:-$REPO}"
criar_federada "github-main" "repo:$SUJEITO:ref:refs/heads/main"
criar_federada "github-pull-requests" "repo:$SUJEITO:pull_request"

echo "5/5 Permissões"
SA_ID=$(az storage account show -n "$SA" -g "$RG" --query id -o tsv)
atribuir() {
  # A identidade acabada de criar pode demorar uns segundos a ficar visível: tenta até 6 vezes.
  for i in 1 2 3 4 5 6; do
    if az role assignment create --assignee "$APP_ID" --role "$1" --scope "$2" -o none 2>/dev/null; then return 0; fi
    sleep 10
  done
  echo "Não foi possível atribuir a permissão $1. Corra o script outra vez." >&2; exit 1
}
atribuir "Contributor" "/subscriptions/$SUB"
atribuir "Storage Blob Data Contributor" "$SA_ID"

cat <<FIM

Pronto. Estes valores vão para as variáveis do repositório GitHub
(Settings > Secrets and variables > Actions > separador Variables):

AZURE_CLIENT_ID=$APP_ID
AZURE_TENANT_ID=$TENANT
AZURE_SUBSCRIPTION_ID=$SUB
TFSTATE_RG=$RG
TFSTATE_ACCOUNT=$SA

Nenhum destes valores é secreto: o acesso só funciona a partir do repositório $REPO.
FIM
