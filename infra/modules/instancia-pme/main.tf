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

# ---------- Aplicação ----------

resource "azurerm_service_plan" "plano" {
  name                = "asp-${local.nome}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.regiao
  os_type             = "Linux"
  sku_name            = var.plano_app
  tags                = local.etiquetas
}

locals {
  url_bd = "postgres://pmeadmin:${random_password.bd.result}@${azurerm_postgresql_flexible_server.bd.fqdn}:5432/pme?sslmode=require"
  definicoes_entra = var.entra == null ? {} : {
    AUTH_MICROSOFT_ENTRA_ID_ID     = var.entra.client_id
    AUTH_MICROSOFT_ENTRA_ID_SECRET = var.entra.client_secret
    AUTH_MICROSOFT_ENTRA_ID_ISSUER = var.entra.issuer
  }
}

resource "azurerm_linux_web_app" "app" {
  name                = "app-${local.nome}-${random_string.sufixo.result}"
  resource_group_name = azurerm_resource_group.rg.name
  location            = var.regiao
  service_plan_id     = azurerm_service_plan.plano.id
  https_only          = true
  tags                = local.etiquetas

  site_config {
    always_on           = var.plano_app != "F1"
    ftps_state          = "Disabled"
    minimum_tls_version = "1.2"
    http2_enabled       = true
    # Aplica migrações (e dados de demonstração, se ativos) e arranca o servidor Next.js.
    app_command_line                  = "node arranque.js && node server.js"
    health_check_path                 = "/login"
    health_check_eviction_time_in_min = 5

    application_stack {
      node_version = "22-lts"
    }
  }

  app_settings = merge({
    CLIENT                                = var.cliente
    DATABASE_URL                          = local.url_bd
    DATABASE_POOL                         = "10"
    AUTH_SECRET                           = random_password.auth.result
    AUTH_TRUST_HOST                       = "true"
    DEMO_LOGIN                            = tostring(var.login_demo)
    APP_URL                               = "https://app-${local.nome}-${random_string.sufixo.result}.azurewebsites.net"
    APPLICATIONINSIGHTS_CONNECTION_STRING = azurerm_application_insights.ai.connection_string
    SCM_DO_BUILD_DURING_DEPLOYMENT        = "false"
    WEBSITE_RUN_FROM_PACKAGE              = "1"
    NODE_ENV                              = "production"
  }, local.definicoes_entra)

  logs {
    http_logs {
      file_system {
        retention_in_days = 7
        retention_in_mb   = 35
      }
    }
  }

  lifecycle {
    # O pacote da aplicação é publicado pelo pipeline, não pelo Terraform.
    ignore_changes = [app_settings["WEBSITE_RUN_FROM_PACKAGE"]]
  }
}
