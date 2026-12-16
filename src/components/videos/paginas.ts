import capaEssentials from '@/assets/videos/capa-vsl.webp'
import capaMentoria from '@/assets/videos/capa-mentoria.webp'
import type { PaginaId } from '@/services/videoService.ts'

export interface PaginaVideo {
  id: PaginaId
  nome: string
  /** Id do vídeo que a página embute (`?v=` do player; definido em pages/<página>/src/main.js do projeto produtos). */
  video: string
  capa: string
}

/** Páginas de venda com VSL, na ordem do carrossel. Live e Membros embutem o mesmo vídeo. */
export const PAGINAS_VIDEO: PaginaVideo[] = [
  { id: 'essentials', nome: 'Essentials', video: 'vsl', capa: capaEssentials },
  { id: 'live', nome: 'Live', video: 'vsl-mentoria', capa: capaMentoria },
  { id: 'membros', nome: 'Membros', video: 'vsl-mentoria', capa: capaMentoria },
]

/** Arquivos prontos na pasta de vídeos do servidor. Escolher um troca o HD e o leve juntos. */
export const VSLS_PRONTAS = [
  { id: 'v4', nome: 'Essentials nova', detalhe: 'v4 · deitado · 13:51', hd: 'vsl-v4-720.mp4', leve: 'vsl-v4-480.mp4', vertical: false },
  { id: 'v3', nome: 'Mentoria', detalhe: 'v3 · deitado · 15:50', hd: 'vsl-v3-720.mp4', leve: 'vsl-v3-480.mp4', vertical: false },
  { id: 'v1', nome: 'Essentials antiga', detalhe: 'v1 · deitado · 14:55', hd: 'vsl-v1-720.mp4', leve: 'vsl-v1-480.mp4', vertical: false },
  { id: 'v2', nome: 'Em pé, para celular', detalhe: 'v2 · em pé · 23 min', hd: 'vsl-v2-720.mp4', leve: 'vsl-v2-480.mp4', vertical: true },
]

/** "vsl-v4-720.mp4" → "v4": a mesma versão que o player manda na retenção por segundo. */
export function versaoDoArquivo(arquivo: string): string {
  return /-(v[\d.]+)-\d+\.mp4$/i.exec(arquivo)?.[1] ?? ''
}
