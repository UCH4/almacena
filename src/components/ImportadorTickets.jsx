import { useRef, useState } from 'react';
import { pesos } from '../services/dinero';

const ACEPTA = 'image/*,application/pdf,.pdf,.html,.htm,.txt';

const VISTA = {
  espera: ['⏳', 'badge-blue', 'En espera'],
  leyendo: ['🔎', 'badge-blue', 'Leyendo'],
  confirmada: ['✅', 'badge-green', 'Cargado'],
  pendiente: ['✋', 'badge-orange', 'Para revisar'],
  duplicada: ['♻️', 'badge-orange', 'Ya estaba cargado'],
  error: ['⚠️', 'badge-red', 'No se pudo leer'],
  deshecha: ['↩️', 'badge-blue', 'Deshecho']
};

export default function ImportadorTickets({ importador, modoLocal, onManual, onRevisar }) {
  const { trabajos, importar, cargarIgual, deshacer, limpiar } = importador;
  const camara = useRef(null);
  const archivos = useRef(null);
  const [encima, setEncima] = useState(false);
  const [pegando, setPegando] = useState(false);
  const [texto, setTexto] = useState('');

  const elegir = (e) => {
    importar(e.target.files);
    e.target.value = ''; // permite volver a elegir el mismo archivo
  };

  const pegar = (e) => {
    const imagenes = Array.from(e.clipboardData?.files || []);
    if (!imagenes.length) return;
    e.preventDefault();
    importar(imagenes);
  };

  const cargarTexto = () => {
    if (!texto.trim()) return;
    importar([new File([texto], 'Texto pegado.txt', { type: 'text/plain' })]);
    setTexto('');
    setPegando(false);
  };

  const terminados = trabajos.some(t => t.estado !== 'espera' && t.estado !== 'leyendo');

  return (
    <section
      className={`card mb-16 importador ${encima ? 'encima' : ''}`}
      aria-label="Escanear tickets"
      onPaste={pegar}
      onDragOver={(e) => { e.preventDefault(); setEncima(true); }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => { e.preventDefault(); setEncima(false); importar(e.dataTransfer.files); }}
    >
      <div className="card-title">🧾 Escanear tickets</div>
      <p className="importador-texto">
        Fotos, capturas, PDF o mails guardados. Podés elegir varios juntos: se cargan solos y te avisamos si alguno necesita revisión.
      </p>
      <div className="importador-botones">
        <button className="btn btn-primary" onClick={() => camara.current.click()}>📷 Sacar foto</button>
        <button className="btn btn-primary" onClick={() => archivos.current.click()}>📎 Elegir archivos</button>
        <button className="btn btn-ghost" onClick={() => setPegando(p => !p)} aria-expanded={pegando}>📋 Pegar texto</button>
        <button className="btn btn-ghost" onClick={onManual}>✏️ Cargar a mano</button>
      </div>
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />
      <input ref={archivos} id="tickets-archivos" type="file" accept={ACEPTA} multiple hidden onChange={elegir} />

      {pegando && (
        <div className="mt-12">
          <textarea
            className="form-input" rows={6} value={texto} onChange={e => setTexto(e.target.value)}
            aria-label="Texto del ticket" placeholder="Pegá acá el detalle de la compra, por ejemplo desde un mail"
          />
          <button className="btn btn-primary btn-sm mt-8" onClick={cargarTexto} disabled={!texto.trim()}>Cargar texto</button>
        </div>
      )}

      <p className="importador-nota">
        {modoLocal
          ? '🔒 Estás sin cuenta: los tickets se leen en este dispositivo y no se envían a ningún lado. Las fotos salen mejor con cuenta, porque usan IA.'
          : 'Las fotos se leen con IA y no se guardan. Los PDF digitales se leen en tu dispositivo.'}
      </p>

      {trabajos.length > 0 && (
        <ul className="importador-lista" aria-live="polite">
          {trabajos.map(t => {
            const [icono, clase, rotulo] = VISTA[t.estado];
            return (
              <li key={t.id}>
                <span aria-hidden="true">{icono}</span>
                <div className="importador-detalle">
                  <strong>{t.compra ? `${t.compra.comercio} · ${pesos(t.compra.total)}` : t.nombre}</strong>
                  <small>
                    {t.paso || t.error || (t.compra && `${t.compra.fecha} · ${t.compra.items.length} ${t.compra.items.length === 1 ? 'ítem' : 'ítems'}`)}
                  </small>
                  {t.estado === 'pendiente' && <small className="motivo">{t.compra.ticket.motivos.join('. ')}. No cuenta en los saldos hasta que lo confirmes.</small>}
                  {t.aviso && <small className="motivo">{t.aviso}</small>}
                </div>
                <span className={`badge ${clase}`}>{rotulo}</span>
                {t.estado === 'pendiente' && <button className="btn btn-primary btn-xs" onClick={() => onRevisar(t.purchaseId)}>Revisar</button>}
                {(t.estado === 'confirmada' || t.estado === 'pendiente') && <button className="btn btn-ghost btn-xs" onClick={() => deshacer(t)}>Deshacer</button>}
                {t.estado === 'duplicada' && <button className="btn btn-ghost btn-xs" onClick={() => cargarIgual(t)}>Cargar igual</button>}
                {t.estado === 'error' && <button className="btn btn-ghost btn-xs" onClick={onManual}>Cargar a mano</button>}
              </li>
            );
          })}
        </ul>
      )}
      {terminados && <button className="btn btn-ghost btn-xs mt-8" onClick={limpiar}>Limpiar lista</button>}
    </section>
  );
}
