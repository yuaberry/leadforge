/**
 * Hook afterPack do electron-builder.
 *
 * PROBLEMA: o filtro de extraResources do electron-builder EXCLUI node_modules
 * — o servidor Next.js standalone ficava sem as dependências rastreadas e
 * morria com MODULE_NOT_FOUND na primeira execução do app instalado.
 *
 * SOLUÇÃO: cópia determinística com fs (sem glob/packer) de desktop/server
 * para resources/app/server dentro do pacote gerado, para todas as
 * plataformas (linux-unpacked, win-unpacked, mac/*.app).
 */
const fs = require('fs');
const path = require('path');

module.exports = async function afterPack(context) {
  const serverSrc = path.join(__dirname, '..', 'server');
  const resourcesDir = path.join(context.appOutDir, 'resources');
  const serverDest = path.join(resourcesDir, 'app', 'server');

  if (!fs.existsSync(path.join(serverSrc, 'server.js'))) {
    throw new Error(
      `[after-pack] ${serverSrc}/server.js ausente — rode "npm run prepare:server" antes do build.`
    );
  }

  fs.rmSync(serverDest, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(serverDest), { recursive: true });
  fs.cpSync(serverSrc, serverDest, { recursive: true });

  // Verificação dura: sem node_modules o app é inútil — falha o build aqui.
  const deps = ['node_modules', '.next', 'public', 'drizzle', 'server.js', path.join('.next', 'static')];
  const missing = deps.filter((rel) => !fs.existsSync(path.join(serverDest, rel)));
  if (missing.length > 0) {
    throw new Error(`[after-pack] cópia incompleta do servidor — ausentes: ${missing.join(', ')}`);
  }

  const sizeMb = (dirSize(serverDest) / 1024 / 1024).toFixed(1);
  console.log(`[after-pack] servidor embutido OK: ${serverDest} (${sizeMb} MB)`);
};

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}
