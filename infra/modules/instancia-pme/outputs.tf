output "url" {
  value = local.url_app
}

output "nome_app" {
  value = azurerm_container_app.app.name
}

output "grupo_recursos" {
  value = azurerm_resource_group.rg.name
}

output "registo" {
  value = azurerm_container_registry.acr.login_server
}

output "servidor_bd" {
  value = azurerm_postgresql_flexible_server.bd.fqdn
}
