// Referencia de reglas para una simulación de una sola sesión. Sin red ni pagos reales.
const copia = x => structuredClone(x)
const texto = x => typeof x === 'string' && x.trim().length > 0
const entero = x => Number.isSafeInteger(x) && x >= 0
export const PLAZO_INICIAL = 24 * 60
export const plazoValido = n => Number.isSafeInteger(n) && n >= 1 && n <= 365 * 24 * 60
const fecha = x => /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x
const clave = (...valores) => JSON.stringify(valores)
const exigir = (condicion, codigo) => {
  if (!condicion) throw Object.assign(new Error(codigo), { codigo })
}
function indice(lista, campo) {
  exigir(Array.isArray(lista), 'lista_invalida')
  const mapa = new Map()
  for (const x of lista) {
    exigir(texto(x[campo]) && !mapa.has(x[campo]), 'identificador_invalido')
    mapa.set(x[campo], x)
  }
  return mapa
}

export function ejemplo() {
  return {
    hoy: '2026-12-30',
    tiendas: [
      { id: 'N', nombre: 'Bahía Norte', region: 'Margarita' },
      { id: 'S', nombre: 'Bahía Sur', region: 'Margarita' },
      { id: 'E', nombre: 'Bahía Este', region: 'Margarita' },
      { id: 'V', nombre: 'El Valle', region: 'Continente' }
    ],
    productos: [
      { id: 'audio', nombre: 'Audífonos Brisa', alcance: 'todas' },
      { id: 'foto', nombre: 'Cámara Horizonte', alcance: 'todas' },
      { id: 'luz', nombre: 'Lámpara Nube', alcance: 'todas' }
    ],
    variantes: [
      { sku: 'A1', producto: 'audio', nombre: 'Azul', precio: 2900, stock: { N: 0, S: 0, E: 0, V: 0 },
        lote: { id: 'L1', fecha: '2027-01-08', unidades: 4, activo: true, sedes: { tiendas: ['N','S'] },
          soloReserva: false, pagoAlLlegar: false } },
      { sku: 'A2', producto: 'audio', nombre: 'Verde', precio: 2900, stock: { N: 0, S: 0, E: 0, V: null } },
      { sku: 'C1', producto: 'foto', nombre: 'Gris', precio: 7900, stock: { N: 0, S: 2, E: 0, V: 0 } },
      { sku: 'L1', producto: 'luz', nombre: 'Blanca', precio: 1000, precios: { S: 1150 },
        stock: { N: 1, S: 3, E: 0, V: 1 } }
    ]
  }
}

export function crearMotor(datos = ejemplo(), { reloj = Date.now } = {}) {
  const d = copia(datos)
  const tiendas = indice(d.tiendas, 'id')
  const productos = indice(d.productos, 'id')
  const variantes = indice(d.variantes, 'sku')
  const estado = d.estado ?? {}
  exigir(!d.estado || d.version === 1, 'version_invalida')
  const pedidos = new Map(estado.pedidos), pagos = new Map(estado.pagos), entradas = new Map(estado.entradas)
  const suscripciones = new Map(estado.suscripciones), mensajes = estado.mensajes ?? []
  let adelantoMs = estado.adelantoMs ?? 0
  exigir(entero(adelantoMs), 'reloj_invalido')
  const ahora = () => reloj() + adelantoMs
  let hoy = d.hoy
  exigir(fecha(hoy), 'fecha_invalida')
  const validarTienda = t => exigir(texto(t.id) && texto(t.nombre) && texto(t.region), 'tienda_invalida')
  for (const t of tiendas.values()) validarTienda(t)
  function validarAlcance(a) {
    if (a === 'todas') return
    exigir(a && Object.keys(a).length === 1 &&
      (texto(a.region) && [...tiendas.values()].some(t => t.region === a.region) ||
       Array.isArray(a.tiendas) && a.tiendas.every(id => tiendas.has(id))), 'alcance_invalido')
  }
  function incluye(a, id) {
    return a === 'todas' || (a.region ? tiendas.get(id).region === a.region : a.tiendas.includes(id))
  }
  const visible = (v, id) => v && tiendas.has(id) && incluye(productos.get(v.producto).alcance, id)
    && incluye(v.alcance, id)
  const exclusiva = (v,id) => Boolean(v.lote?.soloReserva && incluye(v.lote.sedes, id))
  const esperaLlegada = p => p.estado === 'pagada' || p.estado === 'confirmada'
  const colas = new Map([...variantes.keys()].map(sku => [sku, new Set()]))
  // Cada aviso de cobro pertenece a un único pedido. Las alertas de stock llevan otra lista.
  function avisarPago(p, instante) {
    if (p.avisadoEn != null) return
    p.avisadoEn = instante
    p.venceEn = instante + p.plazoMinutos * 60000
    p.avisoLeido = false
  }
  // Los pedidos anteriores a la modalidad sin adelanto ya estaban pagados. No heredan reglas posteriores.
  for (const p of pedidos.values()) {
    if (p.tipo !== 'reserva') continue
    p.soloReserva ??= false
    p.pagoAlLlegar ??= false
    p.cobrado ??= p.pagoAlLlegar ? 0 : p.importe
    if (p.pagoAlLlegar && (esperaLlegada(p) || p.estado === 'pendiente_pago')) {
      // Un pedido anterior a V1.2 recibe el plazo completo al emitir el primer aviso.
      p.plazoMinutos ??= variantes.get(p.sku).lote?.plazoMinutos ?? PLAZO_INICIAL
      exigir(plazoValido(p.plazoMinutos), 'plazo_invalido')
      if (p.estado === 'pendiente_pago') {
        avisarPago(p, ahora())
        exigir(entero(p.avisadoEn) && p.venceEn === p.avisadoEn + p.plazoMinutos * 60000, 'plazo_invalido')
      }
    }
    if (esperaLlegada(p)) colas.get(p.sku).add(p.id)
  }
  const pendientes = v => [...colas.get(v.sku)].map(id => pedidos.get(id))
  const saldo = v => v.lote ? v.lote.unidades - v.recibidas - colas.get(v.sku).size : 0
  function asignar(p, instante = ahora()) {
    colas.get(p.sku).delete(p.id)
    p.estado = p.pagoAlLlegar ? 'pendiente_pago' : 'lista'
    p.origen = 'central'
    if (p.pagoAlLlegar) avisarPago(p, instante)
  }
  function reasignar(p, instante) {
    const v = variantes.get(p.sku)
    const siguiente = pendientes(v).find(q => q.lote === p.lote)
    if (siguiente) asignar(siguiente, instante)
    else liberar(v, p.tienda, 1)
    return siguiente?.id ?? null
  }
  // Al reabrir una sesión cerrada, el siguiente recibe todo su plazo desde su propio aviso.
  function revisarVencimientos() {
    const instante = ahora()
    const vencidos = [...pedidos.values()].filter(p => p.estado === 'pendiente_pago' && p.venceEn <= instante)
      .sort((a,b) => a.venceEn - b.venceEn)
    return vencidos.map(p => {
      p.estado = 'vencida'
      p.liberadaEn = instante
      p.avisoLeido = true
      const siguiente = reasignar(p, instante)
      return { id: p.id, cuenta: p.cuenta, sku: p.sku, tienda: p.tienda, siguiente }
    })
  }
  function avanzarAlVencimiento({id, cuenta}) {
    const p = pedidoPropio(id, cuenta)
    exigir(p.estado === 'pendiente_pago', 'pago_no_pendiente')
    adelantoMs += Math.max(0, p.venceEn - ahora())
    return revisarVencimientos()
  }
  const validarVariante = v => {
    exigir(productos.has(v.producto) && texto(v.nombre), 'variante_invalida')
    validarAlcance(v.alcance)
    exigir(entero(v.precio) && v.precio > 0 && typeof v.avisos === 'boolean', 'configuracion_invalida')
    for (const [id, n] of Object.entries(v.stock)) exigir(tiendas.has(id) && (entero(n) || n === null), 'stock_invalido')
    for (const [id, n] of Object.entries(v.precios)) exigir(tiendas.has(id) && entero(n) && n > 0, 'precio_invalido')
    if (v.lote) {
      const l = v.lote
      if (!Object.hasOwn(l,'soloReserva')) l.soloReserva = false
      if (!Object.hasOwn(l,'pagoAlLlegar')) l.pagoAlLlegar = false
      if (!Object.hasOwn(l,'plazoMinutos')) l.plazoMinutos = PLAZO_INICIAL
      exigir(plazoValido(l.plazoMinutos), 'plazo_invalido')
      validarAlcance(l.sedes)
      exigir(texto(l.id) && fecha(l.fecha) && entero(l.unidades) && typeof l.activo === 'boolean', 'lote_invalido')
      exigir(typeof l.soloReserva === 'boolean' && typeof l.pagoAlLlegar === 'boolean','lote_invalido')
      exigir(saldo(v) >= 0, 'cupo_comprometido')
    }
  }
  for (const p of productos.values()) validarAlcance(p.alcance)
  for (const v of variantes.values()) {
    v.alcance ??= 'todas'
    v.avisos ??= true
    v.precios ??= {}
    v.stock ??= {}
    v.recibidas = d.estado ? v.recibidas ?? 0 : 0
    exigir(entero(v.recibidas), 'entrada_invalida')
    validarVariante(v)
  }
  function exportar() {
    return copia({ version: 1, hoy, tiendas: [...tiendas.values()], productos: [...productos.values()],
      variantes: [...variantes.values()], estado: { pedidos: [...pedidos], pagos: [...pagos],
        entradas: [...entradas], suscripciones: [...suscripciones], mensajes, adelantoMs } })
  }
  function altaTienda(t) {
    validarTienda(t)
    exigir(!tiendas.has(t.id), 'tienda_duplicada')
    tiendas.set(t.id, copia(t))
  }
  function avanzarHasta(dia) {
    exigir(fecha(dia) && dia >= hoy, 'fecha_invalida')
    hoy = dia
  }
  function pausa(a) {
    const v = variantes.get(a.sku)
    if (!visible(v, a.tienda)) return 'fuera_de_alcance'
    if (exclusiva(v, a.tienda)) return 'solo_reserva'
    if (!v.avisos) return 'avisos_desactivados'
    return null
  }
  function revisarAvisos(sku, tienda) {
    for (const [k, a] of suscripciones) {
      if ((sku && a.sku !== sku) || (tienda && a.tienda !== tienda) || pausa(a)) continue
      if (!(variantes.get(a.sku).stock[a.tienda] > 0)) continue
      mensajes.push({ ...a, id: mensajes.length + 1, fecha: hoy, leido: false })
      suscripciones.delete(k)
    }
  }
  function publicar(producto, alcance) {
    exigir(productos.has(producto), 'producto_desconocido')
    validarAlcance(alcance)
    productos.get(producto).alcance = copia(alcance)
    revisarAvisos()
  }
  function configurar(sku, cambios) {
    const v = variantes.get(sku)
    exigir(v && Object.keys(cambios).every(k => ['alcance','precio','precios','avisos','lote'].includes(k)),
      'configuracion_invalida')
    const n = { ...v, ...copia(cambios) }
    if ('lote' in cambios) {
      exigir(cambios.lote && (!v.lote || !('id' in cambios.lote) || v.lote.id === cambios.lote.id),
        'lote_invalido')
      n.lote = { ...v.lote, ...n.lote }
    }
    validarVariante(n)
    variantes.set(sku, n)
    revisarAvisos(sku)
  }
  function ver(sku, tienda) {
    const v = variantes.get(sku)
    if (!visible(v, tienda)) return { visible: false }
    const stock = v.stock[tienda] ?? null
    const precio = v.precios[tienda] ?? v.precio
    // Pausar el lote o agotar su cupo no convierte automáticamente las unidades locales en venta directa.
    const soloReserva = exclusiva(v,tienda)
    const otras = soloReserva ? [] : [...tiendas.values()].filter(t =>
      t.id !== tienda && visible(v, t.id) && !exclusiva(v,t.id) && v.stock[t.id] > 0)
      .map(t => ({ id: t.id, nombre: t.nombre, precio: v.precios[t.id] ?? v.precio }))
    const l = v.lote
    const admite = stock !== null && (stock === 0 || soloReserva) && l?.activo && l.fecha >= hoy && incluye(l.sedes, tienda)
    const cupo = admite ? saldo(v) : 0
    const pagoAlLlegar = Boolean(l?.pagoAlLlegar && (soloReserva || admite))
    const accion = cupo > 0 ? 'reservar' : soloReserva ? 'reserva_cerrada'
      : stock === null ? 'sin_dato' : stock > 0 ? 'comprar'
      : otras.length ? 'otra_tienda' : v.avisos ? 'avisar' : 'agotado'
    const oferta = accion === 'comprar' ? { sku, tienda, precio } :
      cupo > 0 ? { sku, tienda, precio, lote: l.id, fecha: l.fecha, soloReserva, pagoAlLlegar,
        ...(pagoAlLlegar ? { plazoMinutos: l.plazoMinutos } : {}) } : null
    return { visible: true, sku, tienda, producto: productos.get(v.producto).nombre, variante: v.nombre,
      stock, precio, otras, cupo, accion, oferta, soloReserva, pagoAlLlegar,
      permiteAviso: stock === 0 && v.avisos && !soloReserva }
  }
  const catalogo = tienda => [...variantes.keys()].map(sku => ver(sku, tienda)).filter(x => x.visible)

  // Recuento local de unidades disponibles, ignorando las apartadas. Nunca sustituye una recepción pendiente.
  function ajustar({ sku, tienda, stock }) {
    const v = variantes.get(sku)
    exigir(v && tiendas.has(tienda) && entero(stock), 'stock_invalido')
    const antes = v.stock[tienda] ?? 0
    exigir(stock <= antes || pendientes(v).length === 0, 'recibir_primero')
    if (stock > antes && v.stock[tienda] === 0) liberar(v, tienda, stock)
    else v.stock[tienda] = stock
    return ver(sku, tienda)
  }

  // Un ID representa un intento de pago. La aprobación y la toma del cupo son indivisibles aquí.
  function pagar(reserva, { id, cuenta, oferta, aprobado = true }) {
    exigir(texto(id) && texto(cuenta) && oferta, 'pago_invalido')
    const { sku, tienda, precio, lote, fecha: promesa, soloReserva = false, pagoAlLlegar = false } = oferta
    const modalidad = soloReserva || pagoAlLlegar ? [soloReserva,pagoAlLlegar] : []
    const firma = clave(reserva, cuenta, sku, tienda, precio, lote, promesa, ...modalidad,
      ...(pagoAlLlegar && oferta.plazoMinutos != null ? [oferta.plazoMinutos] : []))
    if (pagos.has(id)) {
      exigir(pagos.get(id) === firma, 'id_reutilizado')
      return copia(pedidos.get(id))
    }
    const actual = ver(sku, tienda)
    exigir(actual.visible, 'no_publicado')
    exigir(actual.accion === (reserva ? 'reservar' : 'comprar'), 'sin_disponibilidad')
    exigir(precio === actual.precio && lote === actual.oferta.lote && promesa === actual.oferta.fecha, 'oferta_modificada')
    exigir(soloReserva === actual.soloReserva && pagoAlLlegar === actual.pagoAlLlegar, 'oferta_modificada')
    exigir(!pagoAlLlegar || oferta.plazoMinutos === actual.oferta.plazoMinutos, 'oferta_modificada')
    exigir(aprobado === true, 'pago_rechazado')
    if (!reserva) variantes.get(sku).stock[tienda]--
    const pedido = { id, cuenta, sku, tienda, tipo: reserva ? 'reserva' : 'compra', importe: precio, reintegro: 0,
      estado: reserva ? (pagoAlLlegar ? 'confirmada' : 'pagada') : 'lista',
      ...(reserva ? { lote, promesa, soloReserva, pagoAlLlegar, cobrado: pagoAlLlegar ? 0 : precio } : {}),
      ...(pagoAlLlegar ? { plazoMinutos: oferta.plazoMinutos } : {}) }
    pagos.set(id, firma)
    pedidos.set(id, pedido)
    if (reserva) colas.get(sku).add(id)
    return copia(pedido)
  }
  function comprarCarrito({ id, cuenta, tienda, carrito, aprobado = true }) {
    exigir(texto(id) && texto(cuenta) && Array.isArray(carrito) && carrito.length, 'carrito_invalido')
    const lineas = carrito.map(({ sku, cantidad, precio }) => ({ sku, cantidad, precio }))
    const firma = clave('carrito', cuenta, tienda, lineas)
    if (pagos.has(id)) {
      exigir(pagos.get(id) === firma, 'id_reutilizado')
      return copia(pedidos.get(id))
    }
    const vistos = new Set()
    let importe = 0
    for (const { sku, cantidad, precio } of lineas) {
      exigir(entero(cantidad) && cantidad > 0 && !vistos.has(sku), 'carrito_invalido')
      vistos.add(sku)
      const actual = ver(sku, tienda)
      exigir(actual.visible, 'no_publicado')
      exigir(actual.accion === 'comprar' && actual.stock >= cantidad, 'sin_disponibilidad')
      exigir(actual.precio === precio, 'oferta_modificada')
      importe += cantidad * precio
      exigir(entero(importe), 'importe_invalido')
    }
    exigir(aprobado === true, 'pago_rechazado')
    for (const { sku, cantidad } of lineas) variantes.get(sku).stock[tienda] -= cantidad
    const p = { id, cuenta, tienda, tipo: 'carrito', estado: 'lista', importe, reintegro: 0, lineas }
    pagos.set(id, firma)
    pedidos.set(id, p)
    return copia(p)
  }
  function pedidoPropio(id, cuenta) {
    const p = pedidos.get(id)
    exigir(p && p.cuenta === cuenta, 'pedido_desconocido')
    return p
  }
  function pagarReserva({ id, cuenta, aprobado = true }) {
    const p = pedidoPropio(id, cuenta)
    const estadoInicial = p.estado
    revisarVencimientos()
    exigir(p.estado !== 'vencida', 'plazo_vencido')
    exigir(p.tipo === 'reserva' && p.pagoAlLlegar && p.estado !== 'cancelada','pago_no_pendiente')
    if (p.cobrado === p.importe) return copia(p)
    exigir(estadoInicial === 'pendiente_pago' && p.estado === 'pendiente_pago','pago_no_pendiente')
    exigir(aprobado === true,'pago_rechazado')
    p.cobrado = p.importe
    p.avisoLeido = true
    p.estado = 'lista'
    return copia(p)
  }
  function despachar({ id, cuenta }) {
    const p = pedidoPropio(id, cuenta)
    if (p.estado === 'despachada') return copia(p)
    exigir(p.estado === 'lista' && (p.tipo !== 'reserva' || p.cobrado === p.importe), 'no_despachable')
    p.estado = 'despachada'
    return copia(p)
  }
  function cancelar({ id, cuenta }) {
    const p = pedidoPropio(id, cuenta)
    revisarVencimientos()
    exigir(p.estado !== 'vencida', 'plazo_vencido')
    if (p.estado === 'cancelada') return copia(p)
    exigir(p.estado !== 'despachada', 'ya_despachada')
    const asignada = p.estado === 'lista' || p.estado === 'pendiente_pago'
    if (esperaLlegada(p)) colas.get(p.sku).delete(id)
    p.estado = 'cancelada'
    if (p.avisadoEn != null) p.avisoLeido = true
    p.reintegro = p.cobrado ?? p.importe
    if (p.tipo === 'carrito') {
      for (const { sku, cantidad } of p.lineas) liberar(variantes.get(sku), p.tienda, cantidad)
    } else if (asignada && p.tipo === 'reserva') reasignar(p, ahora())
    else if (asignada) liberar(variantes.get(p.sku), p.tienda, 1)
    return copia(p)
  }
  function avisar({ cuenta, sku, tienda }) {
    exigir(texto(cuenta), 'cuenta_invalida')
    exigir(ver(sku, tienda).permiteAviso, 'aviso_no_disponible')
    const k = clave(cuenta, sku, tienda)
    if (!suscripciones.has(k)) suscripciones.set(k, { cuenta, sku, tienda })
    return copia(suscripciones.get(k))
  }
  function quitarAviso({ cuenta, sku, tienda }) {
    return suscripciones.delete(clave(cuenta, sku, tienda))
  }
  function liberar(v, tienda, n) {
    const anterior = v.stock[tienda]
    v.stock[tienda] += n
    if (anterior !== 0 || n < 1) return
    revisarAvisos(v.sku, tienda)
  }
  // Recepción central por orden de confirmación, incluso si el pedido se paga al llegar.
  function recibir({ id, sku, tienda, unidades, lote }) {
    revisarVencimientos()
    exigir(texto(id) && entero(unidades) && unidades > 0, 'entrada_invalida')
    const firma = clave(sku, tienda, unidades, lote)
    const previa = entradas.get(id)
    if (previa) {
      exigir(previa.firma === firma, 'id_reutilizado')
      return copia(previa.resultado)
    }
    const v = variantes.get(sku)
    exigir(v && tiendas.has(tienda) && entero(v.stock[tienda]), 'stock_desconocido')
    const posterior = v.lote && v.recibidas === v.lote.unidades && lote === undefined
    exigir(posterior || v.lote?.id === lote, 'lote_invalido')
    exigir(posterior || !v.lote || unidades <= v.lote.unidades - v.recibidas, 'excede_lote')
    const cola = pendientes(v).slice(0, unidades)
    const libres = unidades - cola.length
    exigir(entero(v.stock[tienda] + libres), 'stock_invalido')
    if (v.lote && !posterior) v.recibidas += unidades
    const instante = ahora()
    for (const p of cola) asignar(p, instante)
    if (libres) liberar(v, tienda, libres)
    const resultado = { id, sku, tienda, unidades, asignadas: cola.map(p => p.id), libres }
    entradas.set(id, { firma, resultado })
    return copia(resultado)
  }
  function cuenta(cliente) {
    const mios = a => a.cuenta === cliente
    const lista = [...pedidos.values()].filter(mios).map(p => esperaLlegada(p)
      ? { ...p, retrasada: hoy > p.promesa, prevista: variantes.get(p.sku).lote.fecha } : p)
    const todos = [...suscripciones.values()].filter(mios)
    const pausados = todos.filter(pausa).map(a => ({ ...a, motivo: pausa(a) }))
    const avisosPago = lista.filter(p => p.avisadoEn != null)
      .map(p => ({ id:p.id, sku:p.sku, tienda:p.tienda, importe:p.importe, estado:p.estado,
        avisadoEn:p.avisadoEn, venceEn:p.venceEn, leido:p.avisoLeido }))
      .sort((a,b) => b.avisadoEn - a.avisadoEn)
    return copia({ pedidos: lista, avisos: todos.filter(a => !pausa(a)), pausados, mensajes: mensajes.filter(mios), avisosPago })
  }
  function abrirAvisoPago({ id, cuenta }) {
    revisarVencimientos()
    const p = pedidoPropio(id, cuenta)
    exigir(p.avisadoEn != null, 'mensaje_desconocido')
    p.avisoLeido = true
    return copia(p)
  }
  function abrirAviso({ id, cuenta }) {
    const m = mensajes.find(x => x.id === id && x.cuenta === cuenta)
    exigir(m, 'mensaje_desconocido')
    m.leido = true
    return ver(m.sku, m.tienda)
  }
  function revisarCambio({ desde, hacia, carrito }) {
    exigir(desde !== hacia && tiendas.has(desde) && tiendas.has(hacia), 'tienda_invalida')
    const vistos = new Set()
    const lineas = carrito.map(({ sku, cantidad }) => {
      exigir(entero(cantidad) && cantidad > 0 && !vistos.has(sku), 'carrito_invalido')
      vistos.add(sku)
      const a = ver(sku, desde), b = ver(sku, hacia)
      return { sku, cantidad, antes: a.precio ?? null, ahora: b.precio ?? null,
        disponible: b.accion === 'comprar' && b.stock >= cantidad }
    })
    return { desde, hacia, lineas, requiereConfirmacion: lineas.length > 0 }
  }
  function confirmarCambio(revision, aceptar = false) {
    const nueva = revisarCambio({ ...revision, carrito: revision.lineas })
    exigir(clave(nueva) === clave(revision), 'revision_vencida')
    exigir(!nueva.requiereConfirmacion || aceptar === true, 'confirmacion_requerida')
    const linea = ({ sku, cantidad }) => ({ sku, cantidad })
    return { tienda: nueva.hacia, carrito: nueva.lineas.filter(l => l.disponible).map(linea),
      porRevisar: nueva.lineas.filter(l => !l.disponible).map(linea), anterior: nueva.lineas.map(linea) }
  }
  return { exportar, altaTienda, avanzarHasta, publicar, configurar, ajustar, ver, catalogo, revisarCambio, confirmarCambio, comprarCarrito,
    reservar: x => pagar(true, x), comprar: x => pagar(false, x), recibir, despachar, cancelar,
    ahora, revisarVencimientos, avanzarAlVencimiento, abrirAvisoPago,
    pagarReserva, avisar, quitarAviso, cuenta, abrirAviso }
}
