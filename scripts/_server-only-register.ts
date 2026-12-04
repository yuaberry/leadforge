/**
 * Stub do pacote `server-only` para scripts E2E executados com `bun run`.
 *
 * O pacote `server-only` lança erro quando importado fora de um Server
 * Component (ex.: num script Node). Os módulos do servidor LeadForge o
 * importam por convenção, então scripts E2E precisam deste registro para
 * mapear `server-only` para um módulo vazio.
 *
 * Uso: importar ANTES de qualquer módulo do servidor (primeira linha do script).
 */
import Module from "node:module";
import path from "node:path";

const STUB_PATH = path.resolve(import.meta.dir, "..", "src", "test", "server-only-stub.ts");

// Intercepta a resolução do módulo `server-only` e aponta para o stub.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const originalResolve = (Module as any)._resolveFilename;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(Module as any)._resolveFilename = function (request: string, ...args: unknown[]) {
  if (request === "server-only") return STUB_PATH;
  return originalResolve.call(this, request, ...args);
};

export {};
