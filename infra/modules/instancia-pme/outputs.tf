output "url" {
  value = "https://${azurerm_linux_web_app.app.default_hostname}"
}

output "nome_app" {
  value = azurerm_linux_web_app.app.name
}

output "grupo_recursos" {
  value = azurerm_resource_group.rg.name
}

output "servidor_bd" {
  value = azurerm_postgresql_flexible_server.bd.fqdn
}
