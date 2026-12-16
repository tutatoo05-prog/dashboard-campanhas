import { useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { ResumoTile } from '@/components/dashboard/ResumoTile.tsx'
import { MiniBarras } from '@/components/dashboard/WidgetGraficos.tsx'
import { BotaoAvancado, useAvancado } from '@/components/registros/ModoAvancado.tsx'
import { ExplorarVideos } from '@/components/videos/ExplorarVideos.tsx'
import { Segmentado } from '@/components/ui/Segmentado.tsx'
import { PAGINAS_VIDEO } from '@/components/videos/paginas.ts'
import { Carrossel } from '@/components/videos/Carrossel.tsx'
import { RetencaoSegundos } from '@/components/videos/RetencaoSegundos.tsx'
import { formatNumber } from '@/lib/format.ts'
import { fetchVideoMetrics, type VideoMetrics } from '@/services/videoService.ts'

type Periodo = '1' | '7' | '30' | '90' | '0'
const PERIODOS: { id: Periodo; label: string }[] = [
  { id: '1', label: 'Hoje' },
  { id: '7', label: '7 dias' },
  { id: '30', label: '30 dias' },
  { id: '90', label: '90 dias' },
  { id: '0', label: 'Tudo' },
]

const APARELHOS: Record<string, string> = { mobile: 'Celular', desktop: 'Computador', tablet: 'Tablet', outro: 'Outro' }

const pctDe = (parte: number, total: number) => (total > 0 ? (parte / total) * 100 : 0)
/** Uma casa decimal basta aqui: com poucas centenas de pessoas, "5,45%" só parece mais exato. */
const porcento = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const pessoas = (n: number) => `${formatNumber(n)} ${n === 1 ? 'pessoa' : 'pessoas'}`

function duracao(segundos: number | null): string {
  if (segundos === null) return '—'
  const total = Math.round(segundos)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Linhas com barra: nome à esquerda, número à direita e a proporção embaixo. */
function Barras({ linhas, cor }: { linhas: { nome: string; pct: number; valor: string; dica?: string }[]; cor: string }) {
  return (
    <ul className="vd-barras" style={{ '--cor': cor } as CSSProperties}>
      {linhas.map((linha) => (
        <li key={linha.nome}>
          <span>{linha.nome}</span>
          <b>{linha.valor}</b>
          {linha.dica && <small>{linha.dica}</small>}
          <span className="ct-trilho" aria-hidden>
            <i style={{ width: `${Math.min(100, linha.pct)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function Numeros({ data }: { data: VideoMetrics }) {
  const { resumo, conversao } = data
  if (resumo.espectadores === 0) {
    return <p className="wg-card wg-4 wg-vazio">Ninguém deu play nesta página no período. Só contam visitantes que aceitaram os cookies.</p>
  }
  const compra = (nome: string, grupo: { pessoas: number; compraram: number }) => {
    const pct = pctDe(grupo.compraram, grupo.pessoas)
    return { nome, pct, valor: porcento(pct), dica: `${formatNumber(grupo.compraram)} de ${pessoas(grupo.pessoas)}` }
  }
  return (
    <>
      <ResumoTile label="Assistiram" icon="eye" cor="#2a7fff" value={formatNumber(resumo.espectadores)} sub="pessoas que deram play" delta={null} hint="Cada pessoa conta uma vez, mesmo pausando e voltando." grafico={<MiniBarras valores={data.porDia.map((dia) => dia.espectadores)} cor="#2a7fff" />} />
      <ResumoTile label="Deram play" icon="play" cor="#e63946" value={porcento(resumo.taxaPlay)} sub={`de ${formatNumber(resumo.visitantes)} visitantes`} delta={null} hint="Quem deu play dividido por quem abriu a página." />
      <ResumoTile label="Viram quase tudo" icon="chama" cor="#ff9500" value={porcento(pctDe(resumo.assistiram75, resumo.espectadores))} sub={`${pessoas(resumo.assistiram75)}, 75% ou mais`} delta={null} hint="Parte de quem deu play que chegou a 75% do vídeo." />
      <ResumoTile label="Tempo médio" icon="relogio" cor="#9b5de5" value={duracao(resumo.mediaSegundos)} sub={resumo.pessoasComTempo ? `de ${pessoas(resumo.pessoasComTempo)}` : 'sem dado ainda'} delta={null} hint="Até onde as pessoas chegam, em média." />

      <section className="wg-card wg-2" aria-label="Até onde chegam">
        <h2 className="wg-titulo">Até onde chegam</h2>
        <Barras cor="#ff9500" linhas={data.funil.map((etapa) => ({ nome: etapa.rotulo, pct: etapa.pct, valor: formatNumber(etapa.pessoas), dica: porcento(etapa.pct) }))} />
      </section>

      <div className="wg-2 vd-coluna">
        <section className="wg-card" aria-label="Vídeo e venda">
          <h2 className="wg-titulo">Quem vê mais, compra mais?</h2>
          {conversao.identificados === 0 ? (
            <p className="wg-vazio">Aparece quando alguém que assistiu preencher o formulário.</p>
          ) : (
            <>
              <Barras cor="#30b457" linhas={[compra('Viram 75% ou mais', conversao.assistiram75), compra('Viram menos', conversao.outros)]} />
              <p className="vc-dica">Só entra quem se identificou: {pessoas(conversao.identificados)}. Com pouca gente, a diferença pode ser acaso.</p>
            </>
          )}
        </section>
        <section className="wg-card" aria-label="Por aparelho">
          <h2 className="wg-titulo">Onde assistem</h2>
          <Barras
            cor="#2a7fff"
            linhas={data.porAparelho.map((linha) => ({
              nome: APARELHOS[linha.aparelho] ?? linha.aparelho,
              pct: pctDe(linha.espectadores, resumo.espectadores),
              valor: formatNumber(linha.espectadores),
              dica: `${porcento(pctDe(linha.assistiram75, linha.espectadores))} veem quase tudo`,
            }))}
          />
        </section>
      </div>
    </>
  )
}

/** Conteúdos › Vídeos: o vídeo de cada página de venda, o que dá para mudar nele e como está sendo visto. */
export default function VideosPage() {
  const [periodo, setPeriodo] = useState<Periodo>('30')
  // A página escolhida vive no endereço (?pagina=live). Links antigos (?video=vsl-mentoria) abrem na primeira página daquele vídeo.
  const [params, setParams] = useSearchParams()
  const pagina =
    PAGINAS_VIDEO.find((p) => p.id === params.get('pagina')) ?? PAGINAS_VIDEO.find((p) => p.video === params.get('video')) ?? PAGINAS_VIDEO[0]

  const { aberto, abrir, fechar } = useAvancado()

  const consultas = useQueries({
    queries: PAGINAS_VIDEO.map((p) => ({
      queryKey: ['videos', p.id, periodo],
      queryFn: () => fetchVideoMetrics(p.video, Number(periodo), p.nome),
      retry: false,
      placeholderData: keepPreviousData,
    })),
  })
  const atual = consultas[PAGINAS_VIDEO.indexOf(pagina)]
  const erro = atual.error as Error | null
  const numeros = Object.fromEntries(
    PAGINAS_VIDEO.map((p, i) => [p.id, consultas[i].data ? `${formatNumber(consultas[i].data.resumo.espectadores)} assistiram` : '']),
  )

  return (
    <div className="ct-pagina">
      <Carrossel pagina={pagina} numeros={numeros} onPagina={(nova) => setParams(nova.id === PAGINAS_VIDEO[0].id ? {} : { pagina: nova.id }, { replace: true })} />

      <div className="ini-controles ct-controles">
        <Segmentado rotulo="Período" opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} />
        <BotaoAvancado onClick={abrir} />
      </div>
      {aberto && <ExplorarVideos pagina={pagina.nome} periodo={periodo} onClose={fechar} />}

      {erro && <p className="wg-card ini-aviso">{erro.message === 'SESSION_EXPIRED' ? 'Sua sessão expirou. Faça login novamente.' : erro.message}</p>}
      {atual.isLoading && (
        <div className="ct-skel ct-skel-g" aria-hidden>
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      )}

      <div className="wg">
        {atual.data && !erro && <Numeros data={atual.data} />}
        <RetencaoSegundos key={pagina.video} video={pagina.video} />
      </div>

      {atual.data && !erro && (
        <p className="ct-rodape">
          Os números são só da página {pagina.nome} e de quem aceitou os cookies. Última leitura às {new Date(atual.data.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </div>
  )
}
