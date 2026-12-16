import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PAGINAS_VIDEO, VSLS_PRONTAS, type PaginaVideo } from '@/components/videos/paginas.ts'
import { PlayerControl } from '@/components/videos/PlayerControl.tsx'
import { fetchPlayerConfig } from '@/services/videoService.ts'

interface Props {
  pagina: PaginaVideo
  onPagina: (pagina: PaginaVideo) => void
  /** Números de cada página (id → texto curto), mostrados nas capas. */
  numeros: Record<string, string>
}

/** Só as capas: tocar numa do lado a traz para o centro; tocar na do centro, ou nos ajustes de qualquer uma, abre a janela com o player e as opções. */
export function Carrossel({ pagina, onPagina, numeros }: Props) {
  // Guarda a página, não um sim/não: pelos ajustes de uma capa do lado, a janela só abre quando ela já é a do centro.
  const [paginaAberta, setPaginaAberta] = useState<string | null>(null)
  const aberta = paginaAberta === pagina.id
  const centroRef = useRef<HTMLButtonElement>(null)
  // Ao fechar a janela, o foco volta para a capa (só depois que ela reaparece: escondida, não recebe foco).
  const jaAbriu = useRef(false)
  useEffect(() => {
    if (aberta) jaAbriu.current = true
    else if (jaAbriu.current) centroRef.current?.focus({ preventScroll: true })
  }, [aberta])
  // A mesma consulta da janela: já fica em memória quando ela abre.
  const query = useQuery({ queryKey: ['player-config', pagina.video], queryFn: () => fetchPlayerConfig(pagina.video), retry: false })
  const arquivo = query.data?.config.arquivos.hd
  const vsl = VSLS_PRONTAS.find((v) => v.hd === arquivo)
  const indice = PAGINAS_VIDEO.indexOf(pagina)
  const vizinha = (passo: number) => PAGINAS_VIDEO[(indice + passo + PAGINAS_VIDEO.length) % PAGINAS_VIDEO.length]

  return (
    <section className="wg-card vc" aria-roledescription="carrossel" aria-label="Vídeo de cada página" data-tour="Vídeo de cada página" data-tour-text="Passe para o lado para ver o vídeo de cada página. Toque em Ajustes para assistir e mudar as opções dele.">
      <div className="vc-palco">
        {PAGINAS_VIDEO.map((p, i) => {
          const passo = (i - indice + PAGINAS_VIDEO.length) % PAGINAS_VIDEO.length
          const ativa = passo === 0
          return (
            <button
              key={p.id}
              ref={ativa ? centroRef : undefined}
              type="button"
              className="vc-slide"
              data-pos={ativa ? 'centro' : passo === 1 ? 'depois' : 'antes'}
              data-fora={ativa && aberta}
              style={{ backgroundImage: `url(${p.capa})` }}
              aria-label={ativa ? `Ajustes do vídeo da página ${p.nome}` : `Ir para ${p.nome}`}
              aria-haspopup={ativa ? 'dialog' : undefined}
              onClick={(evento) => {
                if (ativa || (evento.target as Element).closest('.vc-ajustes')) setPaginaAberta(p.id)
                if (!ativa) onPagina(p)
              }}
            >
              {!ativa && (
                <span className="vc-capa">
                  <b>{p.nome}</b>
                  {numeros[p.id] && <span>{numeros[p.id]}</span>}
                </span>
              )}
              <span className="vc-ajustes" title={`Ajustes do vídeo da página ${p.nome}`}>
                <i className="fa-solid fa-sliders" aria-hidden />
                {ativa && <span>Ajustes</span>}
              </span>
            </button>
          )
        })}
      </div>

      <div className="vc-legenda">
        <button type="button" className="pc-cal" onClick={() => onPagina(vizinha(-1))} aria-label={`Página anterior: ${vizinha(-1).nome}`}>
          <i className="fa-solid fa-chevron-left" aria-hidden />
        </button>
        <div className="vc-nome" aria-live="polite">
          <h2>{pagina.nome}</h2>
          <p>{vsl ? `${vsl.nome} · ${vsl.detalhe}` : (arquivo ?? (query.error ? 'Não consegui ler as opções deste vídeo' : 'Carregando…'))}</p>
          <span className="vc-pontos" aria-hidden>
            {PAGINAS_VIDEO.map((p) => (
              <i key={p.id} data-on={p.id === pagina.id} />
            ))}
          </span>
        </div>
        <button type="button" className="pc-cal" onClick={() => onPagina(vizinha(1))} aria-label={`Próxima página: ${vizinha(1).nome}`}>
          <i className="fa-solid fa-chevron-right" aria-hidden />
        </button>
      </div>

      {aberta && (
        <PlayerControl
          pagina={pagina}
          origem={centroRef}
          onFechar={() => setPaginaAberta(null)}
        />
      )}
    </section>
  )
}
