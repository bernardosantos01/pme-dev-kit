import type { ConfigClienteEntrada } from "@/core/config/schema";
import demo from "./demo/config";
import oficina from "./oficina/config";
import template from "./_template/config";

/** Registo de clientes. Um cliente novo acrescenta-se aqui. */
export const CLIENTES: Record<string, ConfigClienteEntrada> = { demo, oficina, template };
