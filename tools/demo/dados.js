// Dados inteiramente fictícios para a demonstração e as imagens do catálogo.
// Mantém a mesma resposta do worker; filtros nunca acessam os históricos locais.
;(() => {
  const AGENTES = ['claude', 'codex', 'gemini', 'cursor']
  const PROJETOS = ['api-gateway', 'web-app', 'mobile-app', 'docs-site']
  const TITULOS = ['Add rate limiting to public endpoints', 'Review checkout regression tests', 'Improve the onboarding flow', 'Refine the settings layout', 'Migrate auth middleware to JWT v2', 'Fix flaky integration tests', 'Document the deployment flow', 'Review accessibility on mobile']
  const MODELOS = { claude: 'claude-sonnet-4-5', codex: 'gpt-5-codex', gemini: 'gemini-2.5-pro' }
  const MS_DIA = 86400000
  const soma = (lista, chave) => lista.reduce((n, s) => n + (s[chave] || 0), 0)
  function ativo(lista) {
    const intervalos = lista.map((s) => [s.inicio, s.fim]).sort((a, b) => a[0] - b[0])
    let total = 0, inicio = null, fim = null
    for (const [a, b] of intervalos) {
      if (inicio === null) { inicio = a; fim = b }
      else if (a <= fim) fim = Math.max(fim, b)
      else { total += fim - inicio; inicio = a; fim = b }
    }
    return Math.round((total + (inicio === null ? 0 : fim - inicio)) / 60000)
  }
  function periodo(tipo, deslocamento) {
    const agora = new Date()
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
    const inicio = new Date(hoje)
    if (tipo === 'dia') inicio.setDate(inicio.getDate() + deslocamento)
    else if (tipo === 'semana') inicio.setDate(inicio.getDate() - (inicio.getDay() + 6) % 7 + deslocamento * 7)
    else { inicio.setDate(1); inicio.setMonth(inicio.getMonth() + deslocamento) }
    const fim = new Date(inicio)
    if (tipo === 'dia') fim.setDate(fim.getDate() + 1)
    else if (tipo === 'semana') fim.setDate(fim.getDate() + 7)
    else fim.setMonth(fim.getMonth() + 1)
    const baldes = []
    for (let d = new Date(inicio); d < fim;) {
      baldes.push({ inicio: d.getTime(), rotulo: tipo === 'dia' ? `${d.getHours()}h` : String(d.getDate()) })
      if (tipo === 'dia') d.setHours(d.getHours() + 1)
      else d.setDate(d.getDate() + 1)
    }
    return { inicio: +inicio, fim: +fim, baldes, hoje: +hoje }
  }
  window.demoRelatorio = (tipo, ferramenta = null, deslocamento = 0) => {
    const p = periodo(tipo, deslocamento)
    const todas = []
    for (let dia = p.inicio; dia < p.fim && dia <= p.hoje; dia += MS_DIA) {
      if (tipo !== 'dia' && new Date(dia).getDay() === 0) continue
      for (let i = 0; i < 8; i++) {
        const f = AGENTES[i % 4], minutos = 30 + (i * 7 + new Date(dia).getDate()) % 35
        const inicio = dia + (9 * 60 + i * 46) * 60000
        const conhecido = f !== 'cursor'
        const tokens = conhecido ? minutos * (f === 'gemini' ? 1450 : f === 'codex' ? 1800 : 2300) : 0
        todas.push({ id: `demo-${dia}-${i}`, ferramenta: f, titulo: TITULOS[i], projeto: PROJETOS[(Math.floor(i / 2) + new Date(dia).getDate()) % 4], branch: i % 2 ? 'fix/checkout-test' : 'feat/rate-limit', inicio, fim: inicio + minutos * 60000, minutos, tokens, tokensDisponiveis: conhecido, custo: f === 'claude' ? minutos * .08 : null })
      }
    }
    const sessoes = todas.filter((s) => !ferramenta || s.ferramenta === ferramenta).sort((a, b) => b.fim - a.fim)
    const indice = (t) => Math.max(0, p.baldes.findLastIndex((b) => b.inicio <= t))
    const serie = p.baldes.map((b, i) => {
      const lista = sessoes.filter((s) => indice(s.inicio) === i)
      return { ...b, tokens: soma(lista, 'tokens'), custo: soma(lista, 'custo'), minutosAtivos: ativo(lista), focoMin: lista.length ? 25 : 0, commits: lista.length ? 2 : 0 }
    })
    const projetos = PROJETOS.map((nome) => {
      const lista = sessoes.filter((s) => s.projeto === nome)
      return { nome, tokens: soma(lista, 'tokens'), custo: soma(lista, 'custo'), minutosAtivos: ativo(lista), sessoes: lista.length, commits: lista.length ? 2 : 0,
        ferramentas: AGENTES.filter((f) => lista.some((s) => s.ferramenta === f)).map((nome) => {
          const itens = lista.filter((s) => s.ferramenta === nome)
          return { nome, tokens: soma(itens, 'tokens'), sessoesSemTokens: itens.filter((s) => !s.tokensDisponiveis).length }
        }) }
    }).filter((pr) => pr.sessoes).sort((a, b) => b.minutosAtivos - a.minutosAtivos)
    const ferramentas = AGENTES.filter((f) => sessoes.some((s) => s.ferramenta === f)).map((nome) => {
      const itens = sessoes.filter((s) => s.ferramenta === nome)
      return { nome, tokens: soma(itens, 'tokens'), custo: nome === 'claude' ? soma(itens, 'custo') : null, minutosAtivos: ativo(itens), sessoes: itens.length, sessoesSemTokens: itens.filter((s) => !s.tokensDisponiveis).length }
    })
    const tokens = soma(sessoes, 'tokens'), custo = soma(sessoes, 'custo')
    const entrada = Math.round(tokens * .16), saida = Math.round(tokens * .08), escritaCache = Math.round(tokens * .04)
    const commits = todas.filter((s, i) => i % 3 === 0).map((s, i) => ({ repo: s.projeto, hash: (1234567 + i * 99991).toString(16).padStart(8, '0'), t: s.fim, msg: ['Add retry with backoff', 'Update snapshot tests', 'Improve error messages'][i % 3], branch: s.branch })).sort((a, b) => b.t - a.t)
    const agora = Date.now()
    return {
      ferramenta, ferramentasDisponiveis: AGENTES, ferramentas,
      periodo: { tipo, rotulo: '', inicio: p.inicio, fim: p.fim }, geradoEm: agora,
      totais: { tokens, custo, tokensDetalhe: { entrada, saida, escritaCache, leituraCache: tokens - entrada - saida - escritaCache }, tokensSemPreco: soma(sessoes.filter((s) => s.custo === null), 'tokens'), usosComPreco: sessoes.filter((s) => s.custo !== null).length, sessoesSemTokens: sessoes.filter((s) => !s.tokensDisponiveis).length, minutosAtivos: ativo(sessoes), sessoes: sessoes.length, commits: commits.length, focoMin: soma(serie, 'focoMin'), pomodoros: soma(serie, 'focoMin') / 25, tarefasConcluidas: 3 },
      anterior: { rotulo: '', tokens: Math.round(tokens * .84), custo: custo * .88, minutosAtivos: Math.round(ativo(sessoes) * .9) },
      serie, indiceAtual: deslocamento === 0 ? indice(p.hoje + (tipo === 'dia' ? 16 * 3600000 : 0)) : -1,
      pilhas: { projetos: projetos.map((pr) => pr.nome), minutos: p.baldes.map((_, i) => projetos.map((pr) => ativo(sessoes.filter((s) => s.projeto === pr.nome && indice(s.inicio) === i)))), custo: p.baldes.map((_, i) => projetos.map((pr) => soma(sessoes.filter((s) => s.projeto === pr.nome && indice(s.inicio) === i), 'custo'))) },
      projetos, modelos: ferramentas.filter((f) => f.tokens).map((f) => ({ nome: MODELOS[f.nome], ferramenta: f.nome, tokens: f.tokens, custo: f.custo })), sessoes, commits,
      tarefasConcluidas: [{ texto: 'Review the rate limiting PR', feitaEm: agora - 40 * 60000 }, { texto: 'Write release notes', feitaEm: agora - 120 * 60000 }]
    }
  }
  window.demoTarefas = () => [
    { id: 't1', texto: 'Ship the rate limiting PR', feita: false, criadaEm: Date.now() - 3e6, feitaEm: null },
    { id: 't2', texto: 'Review Gemini and Cursor integration', feita: false, criadaEm: Date.now() - 5e6, feitaEm: null },
    { id: 't3', texto: 'Write release notes', feita: true, criadaEm: Date.now() - 9e6, feitaEm: Date.now() - 120 * 60000 }
  ]
})()
