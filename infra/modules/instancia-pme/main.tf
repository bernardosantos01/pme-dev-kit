terraform {
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.0" }
    random  = { source = "hashicorp/random", version = ">= 3.6" }
  }
}

locals {
  nome      = "pme-${var.cliente}-${var.ambiente}"
  regiao_bd = var.regiao_bd != "" ? var.regiao_bd : var.regiao
  etiquetas = merge({ projeto = "pme-dev-kit", cliente = var.cliente, ambiente = var.ambiente }, var.etiquetas)
}

# Sufixo aleatório: os nomes de App Service e PostgreSQL são globais no Azure.
resource "random_string" "sufixo" {
  length  = 5
  upper   = false
  special = false
}

resource "random_password" "bd" {
  length  = 32
  special = false
}

resource "random_password" "auth" {
  length  = 48
  special = false
}

resource "azurerm_resource_group" "rg" {
  name     = "rg-${local.nome}"
  location = var.regiao
  tags     = local.etiquetas
}

# ---------- Base de dados ----------

resource "azurerm_postgresql_flexible_server" "bd" {
  name                          = "psql-${local.nome}-${random_string.sufixo.result}"
  resource_group_name           = azurerm_resource_group.rg.name
  location                      = local.regiao_bd
  version                       = "16"
  sku_name                      = var.sku_bd
  storage_mb                    = 32768
  backup_retention_days         = 7
  administrator_login           = "pmeadmin"
  administrator_password        = random_password.bd.result
  public_network_access_enabled = true
  tags                          = local.etiquetas

  lifecycle {
    ignore_changes = [zone]
  }
}

# A restrição que impede pedidos de férias sobrepostos usa a extensão btree_gist.
resource "azurerm_postgresql_flexible_server_configuration" "extensoes" {
  name      = "azure.extensions"
  server_id = azurerm_postgresql_flexible_server.bd.id
  value     = "BTREE_GIST"
}

resource "azurerm_postgresql_flexible_server_database" "pme" {
  name      = "pme"
  server_id = azurerm_postgresql_flexible_server.bd.id
  charset   = "UTF8"
  collation = "en_US.utf8"
}

# PoC: só serviços dentro do Azure chegam à base de dados (e sempre com TLS).
# Produção: passar para rede privada (VNet) e desligar o acesso público.
resource "azurerm_postgresql_flexible_server_firewall_rule" "servicos_azure" {
  name             = "servicos-azure"
  server_id        = azurerm_postgresql_flexible_server.bd.id
  start_ip_address = "0.0.0.0"
  end_ip_address   = "0.0.0.0"
}

# ---------- Monitorização ----------

resource "azurerm_log_analytics_workspace" "logs" {
  name                = "log-${local.nome}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.regiao
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.etiquetas
}

resource "azurerm_application_insights" "ai" {
  name                = "appi-${local.nome}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.regiao
  workspace_id        = azurerm_log_analytics_workspace.logs.id
  application_type    = "Node.JS"
  tags                = local.etiquetas
}

# ---------- Aplicação (Azure Container Apps) ----------
# Container Apps em vez de App Service: não usa a quota de App Service (0 em subscrições novas),
# tem escalão gratuito mensal e escala sozinho (de 0 até max_replicas).

resource "azurerm_container_registry" "acr" {
  name                = "acrpme${var.cliente}${random_string.sufixo.result}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.regiao
  sku                 = "Basic"
  # PoC: a Container App lê a imagem com a conta de administração do registo (guardada como segredo da app).
  # Produção: identidade gerida com o papel AcrPull.
  admin_enabled = true
  tags          = local.etiquetas
}

resource "azurerm_container_app_environment" "ambiente" {
  name                       = "cae-${local.nome}"
  resource_group_name        = azurerm_resource_group.rg.name
  location                   = var.regiao
  logs_destination           = "log-analytics"
  log_analytics_workspace_id = azurerm_log_analytics_workspace.logs.id
  tags                       = local.etiquetas
}

locals {
  nome_app = "ca-${local.nome}"
  url_app  = "https://${local.nome_app}.${azurerm_container_app_environment.ambiente.default_domain}"
  url_bd   = "postgres://pmeadmin:${random_password.bd.result}@${azurerm_postgresql_flexible_server.bd.fqdn}:5432/pme?sslmode=require"
  definicoes = merge({
    CLIENT                                = var.cliente
    DATABASE_POOL                         = "10"
    AUTH_TRUST_HOST                       = "true"
    DEMO_LOGIN                            = tostring(var.login_demo)
    APP_URL                               = local.url_app
    APPLICATIONINSIGHTS_CONNECTION_STRING = azurerm_application_insights.ai.connection_string
    NODE_ENV                              = "production"
    PORT                                  = "3000"
    HOSTNAME                              = "0.0.0.0"
    }, var.entra == null ? {} : {
    AUTH_MICROSOFT_ENTRA_ID_ID     = var.entra.client_id
    AUTH_MICROSOFT_ENTRA_ID_ISSUER = var.entra.issuer
  })
  segredos = merge({
    "database-url" = local.url_bd
    "auth-secret"  = random_password.auth.result
    }, var.entra == null ? {} : {
    "entra-secret" = var.entra.client_secret
  })
  variaveis_segredo = merge({
    DATABASE_URL = "database-url"
    AUTH_SECRET  = "auth-secret"
    }, var.entra == null ? {} : {
    AUTH_MICROSOFT_ENTRA_ID_SECRET = "entra-secret"
  })
}

resource "azurerm_container_app" "app" {
  name                         = local.nome_app
  resource_group_name          = azurerm_resource_group.rg.name
  container_app_environment_id = azurerm_container_app_environment.ambiente.id
  revision_mode                = "Single"
  tags                         = local.etiquetas

  registry {
    server               = azurerm_container_registry.acr.login_server
    username             = azurerm_container_registry.acr.admin_username
    password_secret_name = "acr-password"
  }

  secret {
    name  = "acr-password"
    value = azurerm_container_registry.acr.admin_password
  }

  dynamic "secret" {
    for_each = local.segredos
    content {
      name  = secret.key
      value = secret.value
    }
  }

  ingress {
    external_enabled = true
    target_port      = 3000
    transport        = "auto"
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = var.min_replicas
    max_replicas = var.max_replicas

    container {
      name = "app"
      # Imagem provisória: o pipeline publica a imagem real logo a seguir (ver ignore_changes).
      image  = "mcr.microsoft.com/k8se/quickstart:latest"
      cpu    = 0.5
      memory = "1Gi"

      dynamic "env" {
        for_each = local.definicoes
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = local.variaveis_segredo
        content {
          name        = env.key
          secret_name = env.value
        }
      }
    }

    http_scale_rule {
      name                = "pedidos"
      concurrent_requests = "50"
    }
  }

  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }
}
