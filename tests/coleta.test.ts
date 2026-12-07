import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lerGemini } from '../src/coleta/gemini.ts'
import { lerMetaCursor, lerTranscricaoCursor } from '../src/coleta/cursor.ts'
import { atualizarDocumento, reunirColetas, type Cache, type EstadoArquivo, type RegistroUso, type Sessao } from '../src/coleta/leitor.ts'
import { calcularPeriodo, montarRelatorio } from '../src/relatorio.ts'

const arquivo = (): EstadoArquivo<Record<string, never>> => ({ tamanho: 0, mtime: 0, offset: 0, estado: {}, usos: [], sessoes: {} })
const t = '2026-11-14T12:00:00.000Z'
const meta = { sessionId: 'g1', projectHash: 'hash', startTime: t }
const mensagem = { id: 'm1', type: 'gemini', timestamp: t, model: 'gemini-test', content: [{ text: 'Resposta' }], tokens: { input: 1000, output: 50, cached: 100, thoughts: 10, tool: 20, total: 1080 } }
const jsonl = (...rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n'

test('Gemini JSON separa cache já incluído na entrada e inclui pensamento/ferramentas uma vez', () => {
  const a = arquivo()
  lerGemini(JSON.stringify({ ...meta, messages: [{ id: 'u1', type: 'user', timestamp: t, content: 'Corrigir cadastro' }, mensagem] }), '/session.json', 'projeto', a)
  assert.deepEqual(a.usos[0].u, [920, 60, 0, 0, 100])
  assert.equal(a.usos[0].u.reduce((a, b) => a + b), mensagem.tokens.total)
  assert.equal(a.sessoes.g1.titulo, 'Corrigir cadastro')
  assert.equal(a.sessoes.g1.tokensDisponiveis, true)
})

test('Gemini JSONL atualiza resposta repetida, checkpoint e linha final parcial sem duplicar uso', () => {
  const a = arquivo()
  lerGemini(jsonl(meta, { ...mensagem, tokens: null }, mensagem, { $set: { summary: 'Título novo', messages: [mensagem] } }) + '{"id":', '/session.jsonl', 'projeto', a)
  assert.equal(a.usos.length, 1)
  assert.equal(a.sessoes.g1.titulo, 'Título novo')
  assert.equal(a.usos[0].k, 'gemini:g1:m1')
})

test('Gemini registra sessão sem inventar tokens ou caminhos a partir do hash', () => {
  const a = arquivo()
  lerGemini(jsonl(meta, { ...mensagem, tokens: null }), '/session.jsonl', '(sem pasta)', a)
  assert.equal(a.usos.length, 0)
  assert.equal(a.sessoes.g1.tokensDisponiveis, false)
  assert.equal(a.sessoes.g1.p, '(sem pasta)')
})

test('Cursor usa datas explícitas e preserva tokens indisponíveis nos metadados', () => {
  const a = arquivo()
  lerMetaCursor(JSON.stringify({ title: 'Revisar layout', cwd: '/projetos/exemplo', createdAtMs: Date.parse(t), updatedAtMs: Date.parse(t) + 300000 }), '/cursor/chats/hash/c1/meta.json', a)
  assert.equal(a.sessoes.c1.p, 'exemplo')
  assert.equal(a.sessoes.c1.tokensDisponiveis, false)
  assert.deepEqual(a.sessoes.c1.ts, [Date.parse(t), Date.parse(t) + 300000])
  assert.deepEqual(a.usos, [])
})

test('Cursor transcript enriquece metadados sem usar mtime como atividade', () => {
  const a = arquivo()
  const s: Sessao = { id: 'c1', f: 'cursor', titulo: '', p: 'exemplo', b: '', ts: [Date.parse(t)], tokensDisponiveis: false }
  lerTranscricaoCursor(jsonl({ role: 'user', message: { content: [{ type: 'text', text: 'Revisar' }] } }), '/cursor/projects/hash/agent-transcripts/c1/c1.jsonl', new Map([['c1', s]]), a)
  assert.equal(a.sessoes.c1.tokensDisponiveis, false)
  assert.deepEqual(a.sessoes.c1.ts, s.ts)
  assert.equal(a.usos.length, 0)
  const vazio = arquivo()
  lerTranscricaoCursor(jsonl({ role: 'assistant', content: 'Sem data' }), '/agent-transcripts/c2.jsonl', new Map(), vazio)
  assert.deepEqual(vazio.sessoes.c2.ts, [])
})

test('Cursor só contabiliza uso explícito, separa cache e substitui mensagem repetida', () => {
  const a = arquivo()
  const response = { id: 'r1', role: 'assistant', timestamp: t, message: { model: 'cursor-test', usage: { input_tokens: 100, output_tokens: 20, cached_input_tokens: 40 } } }
  lerTranscricaoCursor(jsonl({ type: 'system', cwd: '/dev/app', session_id: 'c1' }, response, response), '/agent-transcripts/c1.jsonl', new Map(), a)
  assert.equal(a.usos.length, 1)
  assert.deepEqual(a.usos[0].u, [60, 20, 0, 0, 40])
  assert.equal(a.sessoes.c1.tokensDisponiveis, true)
})

test('snapshot inválido mantém os últimos dados válidos; assinatura de mesmo tamanho invalida cache', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'orca-coleta-'))
  try {
    const caminho = join(pasta, 'session.json')
    const cache: Cache<Record<string, never>> = { versao: 1, arquivos: {} }
    writeFileSync(caminho, JSON.stringify({ ...meta, messages: [mensagem] }))
    assert.equal(atualizarDocumento(cache, caminho, (txt, a) => lerGemini(txt, caminho, 'a', a), 'a'), true)
    assert.equal(atualizarDocumento(cache, caminho, (txt, a) => lerGemini(txt, caminho, 'b', a), 'b'), true)
    assert.equal(cache.arquivos[caminho].sessoes.g1.p, 'b')
    writeFileSync(caminho, '{')
    assert.equal(atualizarDocumento(cache, caminho, (txt, a) => lerGemini(txt, caminho, 'b', a)), false)
    assert.equal(cache.arquivos[caminho].usos.length, 1)
  } finally { rmSync(pasta, { recursive: true, force: true }) }
})

test('coletas isolam IDs entre agentes e preferem a cópia mais recente após conversão/retomada', () => {
  const antigo = arquivo(), novo = arquivo(), cursor = arquivo()
  lerGemini(jsonl(meta, mensagem), '/old.jsonl', 'exemplo', antigo)
  lerGemini(jsonl(meta, { ...mensagem, tokens: { ...mensagem.tokens, output: 99 } }), '/new.jsonl', 'exemplo', novo)
  antigo.mtime = 1; novo.mtime = 2
  cursor.sessoes.g1 = { id: 'g1', f: 'cursor', titulo: 'Cursor', p: 'exemplo', b: '', ts: [Date.parse(t)], tokensDisponiveis: false }
  const c = reunirColetas([{ versao: 1, arquivos: { antigo, novo, cursor } }])
  assert.equal(c.usos.length, 1)
  assert.equal(c.usos[0].u[1], 109)
  assert.equal(c.sessoes.length, 2)
})

function entrada() {
  const periodo = calcularPeriodo('dia', 0, new Date(t))
  const anterior = calcularPeriodo('dia', -1, new Date(t))
  const sessoes: Sessao[] = ['claude', 'codex', 'gemini', 'cursor'].map((f) => ({ id: 'mesmo-id', f: f as Sessao['f'], titulo: f, p: 'app', b: '', ts: [Date.parse(t), Date.parse(t) + 300000], tokensDisponiveis: f !== 'cursor' }))
  const usos: RegistroUso[] = sessoes.filter((s) => s.f !== 'cursor').map((s) => ({ k: s.f, f: s.f, s: s.id, t: Date.parse(t), p: 'app', m: 'claude-sonnet', u: [100, 10, 0, 0, 20] }))
  return { periodo, usos, sessoes, commits: [], pomodoros: [], tarefas: [], anterior: { usos: [], sessoes: [], periodo: anterior } }
}

test('relatório distingue falta de tokens, preço ausente e sobreposição de atividade', () => {
  const r = montarRelatorio(entrada())
  assert.equal(r.totais.tokens, 390)
  assert.equal(r.totais.sessoesSemTokens, 1)
  assert.equal(r.totais.minutosAtivos, 6)
  assert.equal(r.totais.usosComPreco, 1)
  assert.equal(r.totais.tokensSemPreco, 260)
  assert.equal(r.modelos.length, 3)
  assert.equal(r.sessoes.find((s) => s.ferramenta === 'cursor')!.custo, null)
  assert.equal(r.projetos[0].ferramentas.length, 4)
})

test('filtro preserva ferramentas disponíveis e não atribui tokens de outra IA com mesmo ID', () => {
  const r = montarRelatorio({ ...entrada(), ferramenta: 'cursor' })
  assert.equal(r.sessoes.length, 1)
  assert.equal(r.totais.tokens, 0)
  assert.equal(r.sessoes[0].tokensDisponiveis, false)
  assert.equal(r.ferramentas[0].custo, null)
  assert.deepEqual(r.ferramentasDisponiveis, ['claude', 'codex', 'cursor', 'gemini'])
  assert.equal(r.totais.usosComPreco, 0)
})
