variable "cliente" {
  description = "Identificador do cliente (pasta em clients/). Usado nos nomes dos recursos."
  type        = string
  validation {
    condition     = can(regex("^[a-z0-9]{3,16}$", var.cliente))
    error_message = "Use 3 a 16 letras minúsculas ou números."
  }
}

variable "ambiente" {
  description = "prod, staging, demo…"
  type        = string
  default     = "prod"
}

variable "regiao" {
  description = "Região Azure (dados na UE)."
  type        = string
  default     = "northeurope"
}

variable "regiao_bd" {
  description = "Região da base de dados (algumas regiões não têm capacidade para o escalão gratuito). Vazio = igual à aplicação."
  type        = string
  default     = ""
}

variable "plano_app" {
  description = "SKU do App Service (B1 chega para dezenas de utilizadores)."
  type        = string
  default     = "B1"
}

variable "sku_bd" {
  description = "SKU do PostgreSQL. B_Standard_B1ms é gratuito 12 meses numa conta Azure nova."
  type        = string
  default     = "B_Standard_B1ms"
}

variable "login_demo" {
  description = "Ativa o login de demonstração (sem palavra-passe). Só para PoC: desligar numa instalação real."
  type        = bool
  default     = false
}

variable "entra" {
  description = "Login Microsoft Entra ID (opcional)."
  type = object({
    client_id     = string
    client_secret = string
    issuer        = string
  })
  default   = null
  sensitive = true
}

variable "etiquetas" {
  type    = map(string)
  default = {}
}
