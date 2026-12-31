const TEMAS = [
  ['¿Cómo cargo un ticket?', 'En Compras tocá "Sacar foto" o "Elegir archivos". Podés elegir varios juntos: fotos, capturas, PDF y mails guardados como HTML. También podés pegar el texto. Se cargan solos, uno atrás del otro, y podés seguir usando la app mientras tanto.'],
  ['¿Cómo saco una buena foto?', 'Apoyá el ticket estirado sobre un fondo oscuro, con buena luz y sin sombras, y que se vea entero, incluidos el nombre del comercio y el total.'],
  ['¿Qué significa "Para revisar"?', 'Que algo no cerró: por ejemplo, los productos no suman el total o no se leyó la fecha. La compra se guarda, pero no cuenta en los saldos ni en el stock hasta que toques Revisar y la confirmes.'],
  ['¿Y si cargo dos veces el mismo?', 'Te avisa que ya estaba y no lo duplica. Si de verdad son dos compras iguales, tocá "Cargar igual".'],
  ['Me equivoqué, ¿cómo vuelvo atrás?', 'Recién cargado, tocá Deshacer. Más tarde, buscá la compra y anulala. En los dos casos se corrigen los saldos y el stock.'],
  ['¿Cómo se dividen los gastos?', 'Cada producto se divide en partes iguales entre quienes lo consumen. Al cargar un ticket se asigna a toda la casa, y figura que lo pagó quien lo cargó. Las dos cosas se cambian editando la compra.'],
  ['¿Cómo quedamos a mano?', 'Gastos muestra quién le tiene que pagar a quién. Cuando la transferencia ya esté hecha, tocá "Registrar pago". La app no mueve plata, solo lleva la cuenta.'],
  ['¿Cómo se actualiza el stock?', 'Se suma solo con cada ticket confirmado. Cuando usás algo, tocalo en la Heladera y restá con −; con + agregás. Si baja del mínimo, aparece como sugerencia en la Lista.'],
  ['¿Cómo cargo los vencimientos?', 'En la Heladera tocá "Vencimientos" y sacale una foto a la fecha de cada envase, o elegí varias. Revisá que coincida y guardá. También podés tocar un producto y poner la fecha a mano. Se guarda una fecha por producto: si tenés varios, poné la más próxima.'],
  ['Tengo finales y no quiero cocinar', 'En Recetas elegí "Semana de finales": quedan las de hasta 20 minutos de trabajo que duran al menos 2 días, con las cantidades ya calculadas para eso.'],
  ['¿Cómo descuento lo que cociné?', 'Abrí la receta y elegí para cuántos es: vas a ver qué necesitás, qué falta y qué no alcanza. Al final tocá "Terminé de cocinar", revisá las cantidades y confirmá para descontarlas de la heladera.'],
  ['¿Cómo se eligen las recetas?', 'Primero van las que podés hacer con lo que hay en casa y que se acercan al plato para tu actividad: mitad verduras, un cuarto proteínas y un cuarto hidratos en un día tranquilo, y más hidratos si te movés más. Podés marcar vegetariana, sin TACC o sin lactosa. Es una guía general, no un plan médico.'],
  ['¿Para qué sirve el presupuesto?', 'En Gastos podés poner un tope por mes, total y por categoría. La barra se pone naranja al 80 % y roja al pasarte.'],
  ['¿Cómo invito a alguien?', 'Con cuenta, compartí el código que está en Más. Sin cuenta, agregá a cada conviviente por su nombre para dividir gastos en este dispositivo.'],
  ['¿Cómo comparo precios?', 'En Más → Precios ves cuánto cambió cada producto y dónde lo pagaste menos en los últimos 45 días. Si un súper lo escribe distinto, tocá el producto y unilo con el otro nombre. En la Lista aparece dónde te salió más barato.'],
  ['¿Qué avisos manda?', 'Activalos en Más → Avisos. Con la app cerrada te avisa a la mañana lo que vence hoy o mañana, y en el momento, cuando otra persona de la casa carga una compra o salda una deuda. Cada uno tiene que activarlos en su celular.'],
  ['¿Se hacen copias solas?', 'Con cuenta, sí: una por semana al abrir la app, guardada dos meses en el servicio en la nube de AlacenaApp y visible solo para tu casa. Las ves en Más → Copias automáticas. Restaurar agrega lo que falte, sin duplicar.'],
  ['¿Hay modo oscuro?', 'Sí, en Más → Aspecto. En Automático sigue la configuración de tu teléfono o computadora.'],
  ['¿Funciona sin conexión?', 'Sí, para consultar y cargar. Con cuenta, lo que cargues se sincroniza al volver la señal. Leer fotos necesita conexión, al menos la primera vez.'],
  ['¿Puedo compartir un ticket desde otra app?', 'En Android, con la app instalada: Compartir → AlacenaApp. iPhone no permite que las apps web reciban archivos: ahí usá "Elegir archivos".'],
  ['¿Qué pasa con mis fotos?', 'Con cuenta, se envían a un servicio de IA para leerlas y no se guardan. Sin cuenta, se leen en tu dispositivo.']
];

export default function Ayuda({ modoLocal }) {
  return (
    <div className="page active">
      <div className="page-header"><div className="page-title">Ayuda<small>Cómo funciona cada cosa</small></div></div>
      {modoLocal && (
        <div className="aviso-revision mb-16">
          Estás usando la app sin cuenta: los datos están solo en este dispositivo. Si borrás los datos del navegador se pierden, así que exportá una copia desde Más de vez en cuando.
        </div>
      )}
      {TEMAS.map(([pregunta, respuesta]) => (
        <details key={pregunta} className="card mb-8 ayuda"><summary>{pregunta}</summary><p>{respuesta}</p></details>
      ))}
    </div>
  );
}
