# Uma instância do PME-dev-kit para um cliente. O estado de cada cliente fica num ficheiro próprio
# (chave do backend = <cliente>.tfstate), por isso um apply num cliente nunca mexe noutro.
terraform {
  required_version = ">= 1.9"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.0" }
    random  = { source = "hashicorp/random", version = ">= 3.6" }
  }
  # Preenchido pelo pipeline com -backend-config (ver .github/workflows/deploy.yml).
  backend "azurerm" {}
}

provider "azurerm" {
  # Serviços extra a registar na subscrição (os básicos já são registados pelo provider).
  resource_providers_to_register = ["Microsoft.App", "Microsoft.ContainerRegistry"]
  features {
    resource_group {
      prevent_deletion_if_contains_resources = true
    }
  }
  # Subscrição, tenant e identidade vêm das variáveis ARM_* (login OIDC no GitHub Actions).
}

variable "cliente" { type = string }
variable "ambiente" {
  type    = string
  default = "prod"
}
variable "regiao" {
  type    = string
  default = "northeurope"
}
variable "regiao_bd" {
  type    = string
  default = ""
}
variable "min_replicas" {
  type    = number
  default = 1
}
variable "max_replicas" {
  type    = number
  default = 3
}
variable "login_demo" {
  type    = bool
  default = false
}

module "instancia" {
  source       = "./modules/instancia-pme"
  cliente      = var.cliente
  ambiente     = var.ambiente
  regiao       = var.regiao
  regiao_bd    = var.regiao_bd
  min_replicas = var.min_replicas
  max_replicas = var.max_replicas
  login_demo   = var.login_demo
}

output "url" { value = module.instancia.url }
output "nome_app" { value = module.instancia.nome_app }
output "grupo_recursos" { value = module.instancia.grupo_recursos }
output "registo" { value = module.instancia.registo }
