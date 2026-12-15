import { Popover, PopoverItem } from '@/components/ui/Popover.tsx'
import { formatNumber } from '@/lib/format.ts'
import { rotuloProjeto, type GrupoProjetos } from '@/lib/contatos.ts'

/** Projeto numa pílula só; o menu separa por tipo e mostra quantas pessoas há em cada um. */
export function SeletorProjeto({ grupos, projeto, onProjeto }: { grupos: GrupoProjetos[]; projeto: string; onProjeto: (chave: string) => void }) {
  return (
    <Popover
      rotulo="Escolher o projeto"
      className={`pc-conta ${projeto ? 'pc-cal-on' : ''}`}
      botao={
        <>
          <span className="pc-conta-nome">{projeto ? (projeto.endsWith('||Geral') ? projeto.replace('||', ' ') : rotuloProjeto(projeto)) : 'Todos os projetos'}</span>
          <i className="fa-solid fa-chevron-down pc-seta" aria-hidden />
        </>
      }
    >
      {(fechar) => {
        const escolher = (chave: string) => {
          onProjeto(chave)
          fechar()
        }
        return (
          <div className="pop-rolar ct-pop">
            <PopoverItem ativo={!projeto} onClick={() => escolher('')}>
              Todos os projetos
            </PopoverItem>
            {grupos.map((grupo) => (
              <div key={grupo.tipo} className="pop-grupo">
                {grupo.projetos.length > 1 && <p className="ct-pop-titulo">{grupo.tipo}</p>}
                {grupo.projetos.map((item) => (
                  <PopoverItem key={item.chave} ativo={item.chave === projeto} nota={formatNumber(item.total)} onClick={() => escolher(item.chave)}>
                    {grupo.projetos.length > 1 ? item.nome : grupo.tipo}
                  </PopoverItem>
                ))}
              </div>
            ))}
          </div>
        )
      }}
    </Popover>
  )
}
