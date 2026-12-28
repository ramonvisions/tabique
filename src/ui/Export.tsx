import { useEffect, useRef, useState } from 'react'
import { composeSheet } from '../render/sheet'
import type { Orientation, SheetOpts } from '../render/sheet'
import { toast } from '../state/actions'
import { canShare, download, drawSheet, isIOS, makeFile, share } from '../state/files'
import { set, useStore } from '../state/store'
import { Icon } from './Icon'
import { Page, Segmented, Switch } from './bits'

export function Export() {
  const doc = useStore((s) => s.doc)
  const name = useStore((s) => s.project.name)
  const showMeasures = useStore((s) => s.settings.measures)
  const [type, setType] = useState<'pdf' | 'png'>('pdf')
  const [orientation, setOrientation] = useState<Orientation>('auto')
  const [legend, setLegend] = useState(true)
  const [measures, setMeasures] = useState(showMeasures)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState(false)
  const cv = useRef<HTMLCanvasElement>(null)

  // Vista previa y archivo se preparan por adelantado: al tocar "Compartir",
  // iOS exige que el archivo ya exista.
  useEffect(() => {
    let live = true
    setFile(null)
    setError(false)
    const o: SheetOpts = { name, date: new Date(), orientation, legend, measures }
    const sheet = composeSheet(doc, o)
    void drawSheet(sheet, cv.current!, sheet.w > sheet.h ? 1240 : 900)
    const t = setTimeout(async () => {
      try {
        const f = await makeFile(doc, o, type)
        if (live) setFile(f)
      } catch {
        if (live) setError(true)
      }
    }, 60)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [doc, name, orientation, legend, measures, type])

  const shareable = !!file && canShare(file)
  const label = type.toUpperCase()

  const onShare = async () => {
    if (!file) return
    const r = await share(file)
    if (r === 'fail') {
      download(file)
      toast('No se ha podido compartir: se ha descargado')
    }
  }

  return (
    <Page title="Exportar" onClose={() => set({ panel: null })} className="exportacion">
      <div className="previa">
        <canvas ref={cv} role="img" aria-label="Vista previa de la hoja" />
      </div>
      <div className="cuerpo">
        <Segmented
          label="Formato"
          value={type}
          options={[
            { v: 'pdf', text: 'PDF' },
            { v: 'png', text: 'Imagen PNG' }
          ]}
          onChange={setType}
        />
        <Segmented
          label="Orientación de la hoja"
          value={orientation}
          options={[
            { v: 'auto', text: 'Automática' },
            { v: 'vertical', text: 'Vertical' },
            { v: 'horizontal', text: 'Horizontal' }
          ]}
          onChange={setOrientation}
        />
        <Switch label="Leyenda de símbolos" on={legend} onChange={setLegend} />
        <Switch label="Medidas de las paredes" on={measures} onChange={setMeasures} />
        {error && <p className="error">No se ha podido crear el archivo. Cierra otras apps y vuelve a intentarlo.</p>}
        <div className="botones">
          {!(isIOS && shareable) && (
            <button
              type="button"
              className={shareable ? '' : 'principal'}
              disabled={!file}
              onClick={() => {
                download(file!)
                toast(`${label} descargado`)
              }}
            >
              <Icon n="import" size={20} />
              Descargar {label}
            </button>
          )}
          {shareable && (
            <button type="button" className="principal" onClick={() => void onShare()}>
              <Icon n="share" size={20} />
              Compartir {label}
            </button>
          )}
        </div>
        {isIOS && shareable && (
          <p className="pie">
            Elige WhatsApp, Correo o AirDrop. Para guardarlo en el iPhone, «Guardar en Archivos»{type === 'png' && ' o «Guardar imagen»'}.
          </p>
        )}
      </div>
    </Page>
  )
}
