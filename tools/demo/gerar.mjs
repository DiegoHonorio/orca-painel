// Gera tools/demo/demo.html a partir do painel real (panel/index.html), trocando a API do Orca
// por uma simulada com dados fictícios. Uso: node tools/demo/gerar.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const painel = readFileSync(join(aqui, '../../panel/index.html'), 'utf8')
const demo = painel
  .replace('href="painel.css"', 'href="../../panel/painel.css"')
  .replace('<script src="painel.js"></script>', '<script src="dados.js"></script>\n    <script src="mock.js"></script>\n    <script src="../../panel/painel.js"></script>')
  .replace('<script src="sistema.js"></script>', '<script src="../../panel/sistema.js"></script>')
  .replace('<script src="chats.js"></script>', '<script src="../../panel/chats.js"></script>')
  .replace('<script src="i18n.js"></script>', '<script src="../../panel/i18n.js"></script>')
  .replace('<title>Painel de Trabalho</title>', '<title>Painel de Trabalho (demonstração)</title>')
if (demo === painel) throw new Error('panel/index.html mudou: ajuste gerar.mjs')
writeFileSync(join(aqui, 'demo.html'), demo)
console.log('tools/demo/demo.html gerado')

// Prévia portátil do painel real: funciona via file:// e pode ser enviada como um único HTML.
let css = readFileSync(join(aqui, '../../panel/painel.css'), 'utf8')
css = css.replace(/url\('fonts\/([^']+)'\)/g, (_, nome) => `url('data:font/woff2;base64,${readFileSync(join(aqui, '../../panel/fonts', nome)).toString('base64')}')`)
const scripts = {
  'i18n.js': '../../panel/i18n.js', 'painel.js': '../../panel/painel.js',
  'sistema.js': '../../panel/sistema.js', 'chats.js': '../../panel/chats.js'
}
const portatil = painel
  .replace('lang="en"', 'lang="pt-BR"')
  .replace('<link rel="stylesheet" href="painel.css" />', `<style>${css}\nbody{max-width:480px;margin:auto}html{background:#101217}</style>`)
  .replace('<script src="painel.js"></script>', `<script>${readFileSync(join(aqui, 'dados.js'), 'utf8')}</script>\n<script>${readFileSync(join(aqui, 'mock.js'), 'utf8').replace("q.get('lang') || 'en'", "q.get('lang') || 'pt-BR'")}</script>\n<script src="painel.js"></script>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, nome) => `<script>${readFileSync(join(aqui, scripts[nome]), 'utf8')}</script>`)
  .replace('<title>Painel de Trabalho</title>', '<title>v0.7.0 · Painel de Trabalho · dados fictícios</title>')
  .replace('<body>', '<body><div style="color:#8c93a1;font-size:11px;padding:4px 0 14px">v0.7.0 · demonstração com dados fictícios</div>')
writeFileSync(join(aqui, 'previa-v07.html'), portatil)
console.log('tools/demo/previa-v07.html gerado (autônomo, somente dados fictícios)')
