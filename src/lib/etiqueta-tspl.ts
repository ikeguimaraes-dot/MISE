import { inspectionText, labelExpiryFormat, formatLabelExpiry, frenezeLabelDate, frenezeLabelTime } from '@/lib/label-expiry'

export type EtiquetaTsplData = {
  marca?: string | null
  lote?: string | null
  sif?: string | null
  selo?: string | null
  nome: string
  categoria_anvisa?: string | null
  categoria?: string
  metodo?: string | null
  dataManipulacao: string | Date
  validade: string | Date
  respNome: string
  id: string
  quantidade?: number
  expiryFormat?: 'date' | 'datetime'
  layout?: 'freneze'
}

function fmtDate(v: string | Date): string {
  return new Date(v).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })
}

// Remove acentos, aspas e o símbolo de grau — a fonte bitmap interna da
// impressora TSPL não os renderiza (grau vira código, acentos somem/quebram).
const diacritics = new RegExp('[\\u0300-\\u036f]', 'g')
function ascii(s?: string | null): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(diacritics, '')
    .replace(/°C/gi, ' C')
    .replace(/°/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/"/g, "'")
}

function wrapText(value: string, maxChars: number, maxLines: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []

  for (const word of words) {
    const chunks = word.match(new RegExp(`.{1,${maxChars}}`, 'g')) ?? []
    for (const chunk of chunks) {
      const current = lines.at(-1)
      if (current && `${current} ${chunk}`.length <= maxChars) {
        lines[lines.length - 1] = `${current} ${chunk}`
      } else {
        lines.push(chunk)
      }
    }
  }

  if (lines.length > maxLines) {
    const visible = lines.slice(0, maxLines)
    visible[maxLines - 1] = visible[maxLines - 1].slice(0, maxChars - 3) + '...'
    return visible
  }
  return lines
}

// Mantém a fonte grande ("4" = 24x32) e quebra o nome na largura útil de 448 dots.
function productNameLines(value: string, maxLines = 5): string[] {
  const name = ascii(value).trim() || 'SEM NOME'
  return wrapText(name, 18, maxLines)
}

const setup = ['SIZE 60 mm, 60 mm', 'GAP 2 mm, 0 mm', 'SET BUZZER OFF', 'DIRECTION 1', 'CLS']

// A área útil de 416 pontos acomoda 34 caracteres em escala normal.
const columns = 34

export function frenezeTitle(value: string) {
  const name = value.trim().replace(/\s+/g, ' ')
  const wideColumns = columns / 2
  if (name.length <= wideColumns) return { lines: [name], scale: 2 }
  // Equilibre as duas linhas sem deixar o hífen da unidade isolado.
  let split = -1
  for (let i = name.length - wideColumns - 1; i <= wideColumns; i++) {
    if (name[i] !== ' ' || name[i - 1] === '-' || name[i + 1] === '-') continue
    if (Math.abs(i - name.length / 2) < Math.abs(split - name.length / 2)) split = i
  }
  if (split > 0) return { lines: [name.slice(0, split), name.slice(split + 1)], scale: 2 }

  // Divida palavras longas se a quebra por espaços descartaria o fim do nome.
  const lines = wrapText(name, columns, 3)
  if (name.length <= 3 * columns && lines.join(' ') !== name) {
    return { lines: name.match(new RegExp(`.{1,${columns}}`, 'gu')) ?? [], scale: 1 }
  }
  return { lines, scale: 1 }
}

function buildFrenezeTSPL(data: EtiquetaTsplData): string {
  const copies = data.quantidade ?? 1
  if (!Number.isSafeInteger(copies) || copies < 1 || copies > 500) throw new Error('Quantidade de cópias inválida.')
  if (!data.nome.trim()) throw new Error('Informe o produto antes de imprimir.')
  // O tamanho, o sensor e o avanço do papel ficam a cargo da impressora.
  const commands = ['CLS']
  const left = 32
  const right = 448
  const text = (value: string, x: number, y: number, scale = 1) => {
    commands.push(`TEXT ${x},${y},"2",0,${scale},${scale},"${value}"`)
  }
  const rightText = (value: string, y: number, scale = 1) => {
    text(value, right - value.length * 12 * scale, y, scale)
  }
  const title = frenezeTitle(ascii(data.nome))
  const titleHeight = 24 * title.scale
  const lastTitleY = 24 + (title.lines.length - 1) * (titleHeight + 4)
  title.lines.forEach((line, index) => text(line, left, 24 + index * (titleHeight + 4), title.scale))
  // Duas linhas livres de 24 pontos depois do último caractere do cabeçalho.
  let y = lastTitleY + titleHeight + 48
  const method = wrapText(ascii(data.metodo), columns, 2)
  const traceability = [data.marca && `Marca: ${data.marca}`, data.lote && `Lote: ${data.lote}`, inspectionText(data.sif, data.selo)]
    .filter(Boolean).join(' / ')
  const availableLines = Math.floor((256 - y + 4) / 28)
  const details = wrapText(ascii(traceability), columns, availableLines - method.length)
  for (const line of [...method, ...details]) {
    text(line, left, y)
    y += 28
  }

  const expiry = new Date(data.validade)
  const top = Math.max(204, y + 4)
  commands.push(`BAR ${left},${top},${right - left},2`)
  text('Manipulacao', left, top + 10)
  rightText(frenezeLabelDate.format(new Date(data.dataManipulacao)), top + 10)
  text('Validade', left, top + 52)
  rightText(frenezeLabelDate.format(expiry), top + 40, 2)
  rightText(`ate ${frenezeLabelTime.format(expiry)}`, top + 94)
  commands.push(`BAR ${left},${top + 124},${right - left},2`)

  const responsible = `Resp. ${ascii(data.respNome)}`.slice(0, columns)
  const code = `#${data.id.slice(0, 6).toUpperCase()}`
  const stacked = responsible.length + code.length + 1 > columns
  text(responsible, left, stacked ? 396 : 420)
  rightText(code, stacked ? 424 : 420)
  commands.push(`PRINT 1,${copies}`)
  return commands.join('\r\n') + '\r\n'
}

// Monta os comandos TSPL da etiqueta 60x60mm (480x480 dots @ 203dpi),
// com as coordenadas Y distribuídas de forma equilibrada pela altura da etiqueta:
// nome+método no topo, bloco de datas centralizado, resp./#ID na base.
export function buildTSPL(data: EtiquetaTsplData): string {
  if (data.layout === 'freneze') return buildFrenezeTSPL(data)
  const { nome, categoria, metodo, dataManipulacao, validade, respNome, id, quantidade = 1 } = data
  const format = labelExpiryFormat(dataManipulacao, validade, false, data)
  const left = 16
  const cmds = [...setup]

  let y = 24
  // Nome sempre na fonte grande; quando necessário, continua na linha seguinte.
  for (const line of productNameLines(nome, data.marca || data.lote || categoria ? 4 : 5)) {
    cmds.push(`TEXT ${left},${y},"4",0,1,1,"${line}"`)
    y += 36
  }
  if (categoria) {
    for (const line of wrapText(ascii(categoria), 38, 2)) {
      cmds.push(`TEXT ${left},${y},"1",0,1,1,"${line}"`)
      y += 16
    }
  }
  if (metodo) {
    y += 6
    cmds.push(`TEXT ${left},${y},"1",0,1,1,"${ascii(metodo.toUpperCase())}"`)
    y += 16
  }
  // O bloco inferior desce conforme o nome ganha linhas, sem sobrepor informações.
  y = Math.max(180, y + 14)
  cmds.push(`BAR ${left},${y},448,3`)
  y += 24
  cmds.push(`TEXT ${left},${y},"2",0,1,1,"MANIPULACAO: ${formatLabelExpiry(dataManipulacao, format)}"`)
  y += 30
  // Validade em destaque — fonte "4" (24x32) só na data, é a info mais crítica pra cozinha.
  // Rótulo fica na fonte "2" de sempre, centralizado verticalmente contra a data maior.
  cmds.push(`TEXT ${left},${y + 6},"2",0,1,1,"VALIDADE:"`)
  cmds.push(`TEXT ${left + 116},${y},"4",0,1,1,"${fmtDate(validade)}"`)
  y += 36
  if (format === 'datetime') {
    const horaValidade = new Date(validade).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
    cmds.push(`TEXT ${left + 116},${y},"2",0,1,1,"ATE ${horaValidade}"`)
    y += 24
  }
  cmds.push(`BAR ${left},${y},448,3`)
  y += 32
  cmds.push(`TEXT ${left},${y},"2",0,1,1,"RESP.: ${categoria ? ascii(respNome).slice(0, 30) : ascii(respNome)}"`)
  y += 28
  const inspection = inspectionText(data.sif, data.selo)
  if (inspection) {
    cmds.push(`TEXT ${left},${y},"1",0,1,1,"${ascii(inspection).slice(0, 54)}"`)
    y += 20
  }
  for (const [title, value] of [['MARCA', data.marca], ['LOTE', data.lote]]) {
    if (value) {
      cmds.push(`TEXT ${left},${y},"1",0,1,1,"${ascii(`${title}: ${value}`).slice(0, 54)}"`)
      y += 16
    }
  }
  cmds.push(`TEXT ${left},${y},"1",0,1,1,"#${id.slice(0, 6).toUpperCase()}"`)
  cmds.push(`PRINT ${quantidade}`)

  return cmds.join('\r\n') + '\r\n'
}

// Bytes UTF-8 → base64 (método seguro, evita corromper bytes >127 que btoa direto quebraria).
export function tsplToBase64(tspl: string): string {
  const bytes = new TextEncoder().encode(tspl)
  let bin = ''
  bytes.forEach(b => (bin += String.fromCharCode(b)))
  return btoa(bin)
}
