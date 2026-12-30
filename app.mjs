import {ejemplo,crearMotor} from './motor.mjs?v=11'
import {icons} from './iconos.mjs'

const app = document.querySelector('#app'), panel = document.querySelector('#panel'), sheets = document.querySelector('#sheets'), stage=document.querySelector('#stage')
const mobile = window.matchMedia('(max-width: 839px)')
const STORE_KEY='guuao.disponibilidad.v1', account='demo'
const cases = {
  reserva:{sku:'A1',icon:'CalendarClock',title:'Reserva pagada',line:'Reserva sin inventario y sigue tu pedido hasta el despacho.',short:'Reserva'},
  'solo-reserva':{sku:'R2',icon:'CalendarCheck',title:'Solo reserva',line:'Aparta sin adelanto y paga cuando llegue a GUUAO.',short:'Solo reserva'},
  tiendas:{sku:'C1',icon:'Store',title:'Disponible en otra tienda',line:'Encuentra una sede con unidades y revisa tu carrito.',short:'Tiendas'},
  avisos:{sku:'R1',icon:'BellRing',title:'Aviso de reposición',line:'Pide un aviso y simula la llegada de unidades.',short:'Avisos'}
}
const meta={
 A1:['buds','Audio','Negro','wireless auriculares audífonos inalámbricos'],
 A2:['airpods','Audio','Blanco','wireless auriculares audífonos inalámbricos'],
 C1:['action','Fotografía','Grafito','cámara deportiva cámara de acción video'],
 R2:['redmi-watch','Edición especial','Negro','reloj deportivo inteligente edición limitada solo reserva'],
 R1:['redmi-watch','Accesorios','Negro','reloj deportivo inteligente smart watch'],
 L1:['apple-20','Carga','Blanco','cargador USB-C carga rápida'],
 F1:['power-10','Carga','Negro','batería portátil power bank USB-C']
}
function addEdition(data){
 if(!data.productos.some(p=>p.id==='edicion'))data.productos.push({id:'edicion',nombre:'Reloj Pulse Edición',alcance:'todas'})
 if(!data.variantes.some(v=>v.sku==='R2')){
   const stock=Object.fromEntries(data.tiendas.map(t=>[t.id,({N:3,S:2,E:1,V:2})[t.id]??1]))
   data.variantes.push({sku:'R2',producto:'edicion',nombre:'Negro',precio:5990,stock,recibidas:0,avisos:true,alcance:'todas',precios:{},
     lote:{id:'LR2',unidades:2,fecha:'2027-01-15',activo:true,sedes:'todas',soloReserva:true,pagoAlLlegar:true}})
 }
 return data
}
function base(){
 const data=ejemplo()
 data.productos.find(p=>p.id==='luz').nombre='Cargador Nube'
 data.productos.push({id:'reloj',nombre:'Reloj Pulse',alcance:'todas'},{id:'power',nombre:'Batería portátil Ola',alcance:'todas'})
 data.variantes.push({sku:'R1',producto:'reloj',precio:4990,stock:{N:0,S:0,E:0,V:0}},{sku:'F1',producto:'power',precio:2490, stock:{N:3,S:0,E:2,V:2}})
 data.variantes.forEach(v=>v.nombre=meta[v.sku][2])
 return addEdition(data)
}
const blank=()=>({sede:'N',carrito:[],guardados:[],entrega:'Retiro',seq:1001,medios:{},case:'reserva',sku:'A1',last:null})
let engine, st, snap, client, saving=true, view='product', selectedOrder='', modal='', target='', comparison, basketPay, menuOpen=false, tab='recorridos', draft, enableError=false, intake='', amount=1, filter='', search='', messageTimer, previous='', productReturn='home', modalFocus, lastFocus, dropOther=false
const money = n=>`$${(n/100).toFixed(2).replace('.',',')}`
const escape = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const str = v=>escape(v)
const join = items=>items.join('')
const nUnits = n=>`${n} ${n===1?'unidad':'unidades'}`
const date = d=>d?new Intl.DateTimeFormat('es-VE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`)).replaceAll('.',''):'Sin fecha'
const plusDays = (day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const code = prefix=>prefix + String(st.seq++)
const i=(name,size=20)=>`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icons[name]||''}</svg>`
const logo=()=>'<img class="brand" width="167" height="23" src="./media/guuao.svg" alt="GUUAO App">'
const photo=(sku,cls='')=>`<span class="photo ${sku} ${cls}"><img src="./media/${meta[sku][0]}.webp" alt="" draggable="false"></span>`
const button=(action,body,cls='',value='',label='',attrs='')=>`<button type="button" data-action="${action}"${value!==''?` data-value="${str(value)}"`:''}${cls?` class="${cls}"`:''}${label?` aria-label="${str(label)}"`:''} ${attrs}>${body}</button>`
const iconBtn=(action,name,label,value='',cls='')=>button(action,i(name,21),`icon-btn ${cls}`,value,label)
const row=(action,icon,title,sub='',value='',cls='')=>button(action,`${i(icon,21)}<span>${str(title)}${sub?`<small>${str(sub)}</small>`:''}</span>${i('ChevronRight',17)}`,`row-link ${cls}`,value)
const shop=id=>snap.tiendas.find(t=>t.id===id)
const store=id=>str(shop(id)?.nombre||'Tienda')
const variant=id=>snap.variantes.find(v=>v.sku===id)
const product=id=>snap.productos.find(p=>p.id===variant(id)?.producto)
const title=id=>str(product(id)?.nombre)
const subtitle=id=>str(variant(id)?.nombre)
const amountItems=()=>st.carrito.reduce((a,b)=>a+b.cantidad,0)
const info=(id=st.sku,t=st.sede)=>engine.ver(id,t)
const selectedMsg=(sku=st.sku,t=st.sede)=>client.avisos.some(m=>m.sku===sku&&m.tienda===t)
const missed=()=>client.mensajes.filter(a=>!a.leido).length
const waitingArrival=o=>o?.estado==='pagada'||o?.estado==='confirmada'
const awaitingPayment=o=>o?.estado==='pendiente_pago'
const isOpen=o=>waitingArrival(o)||awaitingPayment(o)||o?.estado==='lista'
const collected=o=>o?.cobrado??o?.importe??0
const pendingOrders=()=>client.pedidos.filter(isOpen)
const activeRes=()=>pendingOrders().filter(o=>o.sku===st.sku&&o.tipo==='reserva')
const hasStock=(s,t=st.sede,q=1)=>{const d=info(s,t);return d.visible&&d.accion==='comprar'&&d.stock>=q}
const asList=o=>o.lineas||[{sku:o.sku,cantidad:1,precio:o.importe}]
const subm=(txt)=>`<span class="tiny">${txt}</span>`
const ariaOn=b=>`aria-pressed="${!!b}"`
const checked=b=>b?' checked':''
const disabled=b=>b?' disabled':''
const badge=n=>n?`<b class="numeric">${Math.min(99,n)}</b>`:''
function reloadModel(){snap=engine.exportar();client=engine.cuenta(account)}
function save(){
 reloadModel()
 try{localStorage.setItem(STORE_KEY,JSON.stringify({v:1,datos:snap,ui:st}))}catch{saving=false}
}
function load(){
 try{
   const raw=JSON.parse(localStorage.getItem(STORE_KEY))
   if(raw?.v!==1||!Object.hasOwn(cases,raw.ui.case)||!Object.hasOwn(meta,raw.ui.sku))throw Error()
   st=raw.ui
   engine=crearMotor(addEdition(raw.datos))
   reloadModel()
   if(!shop(st.sede)||!Object.keys(meta).every(s=>variant(s)))throw Error()
 }catch{st=blank();engine=crearMotor(base());reloadModel()}
}
function notify(msg){
 const el=document.getElementById('toast')
 el.textContent=msg;el.classList.add('shown')
 clearTimeout(messageTimer)
 messageTimer=setTimeout(()=>el.classList.remove('shown'),3200)
}
function removeToast(){
 clearTimeout(messageTimer);document.getElementById('toast').classList.remove('shown')
}
function errMsg(e){
 return ({
   cupo_comprometido:'Ya se asignó parte del lote. Conserva al menos las unidades recibidas y las reservas confirmadas.',
   fecha_invalida:'Revisa la fecha de llegada.',
   lote_invalido:'Verifica la fecha y el tamaño del lote.',
   pago_rechazado:'Pago rechazado en la simulación. Tu cupo y tu saldo siguen igual.',
   reserva_agotada:'Los cupos se agotaron. Vuelve a consultar la ficha.',
   sin_disponibilidad:'La disponibilidad cambió. Vuelve a revisar el producto.',
   stock_insuficiente:'Ya no quedan tantas unidades. Revisa la cantidad.',
   no_publicado:'Este producto ya no se muestra en esta tienda.',
   revision_vencida:'El carrito cambió. Revisa la nueva propuesta.',
   oferta_modificada:'Cambiaron las condiciones. Revisa la ficha antes de pagar.',
   no_despachable:'Primero hay que recibir y asignar la mercancía.',
   aviso_no_disponible:'La disponibilidad ha cambiado. Revisa el producto.',
   excede_lote:'Esa cantidad supera el lote pendiente.',
   recibir_primero:'Registra primero las unidades que llegaron para las reservas.',
   stock_desconocido:'Confirma primero las existencias de esta sede.'
 })[e?.codigo]||'No se aplicó el cambio. Comprueba los datos e inténtalo de nuevo.'
}
function statusBar(){
 document.querySelector('#status').innerHTML=`<span>9:41</span><b></b><span>${i('Signal',15)}${i('Wifi',15)}${i('BatteryFull',19)}</span>`
}
function header(){
 return `<header class="app-head">
 <div class="identity">${button('home',logo(),'brand-btn','','Inicio de GUUAO')}
   ${button('demo',`${i('SlidersHorizontal',14)} Demo`,'mobile-only demo-open','','Demo y configuración')}
   <div class="actions">
    ${button('orders',`${i('Package',22)}${badge(pendingOrders().length)}<span>Mis pedidos</span>`,'icon-btn order-btn','','Mis pedidos')}
    ${button('messages',`${i('Bell',21)}${badge(missed())}`,'icon-btn','','Mis avisos')}
    ${button('account','<span>C</span>','avatar','','Mi cuenta')}
   </div>
 </div>
 </header>`
}
function locationPicker(){
 return `<div class="dest">
   <div class="fulfil">${['Envío','Retiro'].map((v,index)=>button('mode',`${i(index?'Store':'Truck',16)} ${v}`,'',v,v,ariaOn(st.entrega===v))).join('')}</div>
   ${button('stores',`<span class="active-dot"></span><span>${store(st.sede)}<small>${str(shop(st.sede).region)}</small></span>${i('ChevronDown',17)}`,'location','',`Cambiar tienda, ${store(st.sede)}`)}
 </div>`
}
function subhead(text,back='home',extra=''){
 return `<div class="subhead">${iconBtn(back,'ArrowLeft','Volver')}<h2>${text}</h2>${extra||'<span class="spacer"></span>'}</div>`
}
function cartBtn(){
 return button('cart',`${i('ShoppingCart',21)}${badge(amountItems())}`,'icon-btn cart-btn','','Ver carrito')
}
function tabs(){
 const tabs=[['home','House','Inicio'],['stores','Store','Tiendas'],['orders','Package','Pedidos'],['messages','Bell','Avisos'],['account','UserRound','Mi cuenta']]
 const current=({product:'home',order:'orders',checkout:'orders',cart:'home'})[view]||view
 return `<nav class="tabs" aria-label="GUUAO App">${tabs.map(([key,icon,label])=>button(key,`${i(icon,21)}<span>${label}</span>${key==='messages'&&missed()?'<b></b>':''}`,key,'',label,current===key?'aria-current="page"':'')).join('')}</nav>`
}
function empty(icon,heading,explain,action='home',label='Ver catálogo'){
 return `<section class="empty"><span class="icon-spot">${i(icon,28)}</span><h2>${heading}</h2><p>${explain}</p>${action?button(action,label,'outline'):''}</section>`
}
function missing(){
 return `${subhead('Producto')}<div class="scroller">${empty('EyeOff',`Fuera del catálogo de ${store(st.sede)}`,'Esta presentación no se muestra en la tienda elegida. Puedes consultar otra sede.','stores','Cambiar tienda')}${button('home','Volver al catálogo','text-btn full')}</div>`
}
function state(v){
 if(!v.visible)return ['Oculto','neutral']
 switch(v.accion){
   case 'comprar':return ['Disponible','green']
   case 'reservar':return v.soloReserva?['Solo reserva','teal']:['En reserva','orange']
   case 'reserva_cerrada':return ['Solo reserva','neutral']
   case 'otra_tienda':return ['En otra tienda','blue']
   case 'sin_dato':return ['Por verificar','neutral']
   default:return ['Agotado','purple']
 }
}
function pill(v){const [label,color]=state(v);return `<span class="pill ${color}">${label}</span>`}
function sceneFor(sku){return ({A1:'reserva',A2:'reserva',C1:'tiendas',R1:'avisos',R2:'solo-reserva'})[sku]||st.case}
function rowsForOrders(items=client.pedidos){
 return join([...items].reverse().map(o=>{
 const line=asList(o)[0],t=orderText(o)
 return button('order',`${photo(line.sku,'thumb')}<span class="flex1"><strong>${title(line.sku)}${asList(o).length>1?` +${asList(o).length-1}`:''}</strong><small>${store(o.tienda)} · ${str(o.id)}</small><span class="pill ${t[1]}">${t[0]}</span></span>${i('ChevronRight',18)}`,'order-line',o.id)
 }))
}
function shopHome(){
 return `${locationPicker()}
  <div class="search-group"><label class="search">${i('Search',19)}<input id="search" type="search" autocomplete="off" autocapitalize="none" aria-label="Buscar productos" placeholder="Buscar productos" value="${str(search)}"></label>${cartBtn()}</div>
  <div class="scroller home-scroll">
   <div class="section-heading"><h2>Productos</h2>${button('filter',`${i('ListFilter',15)} Solo disponibles`,'tag-filter','','Solo disponibles en esta tienda',ariaOn(!!filter))}</div>
   <div id="results">${results()}</div>
  </div>`
}
function results(){
 const normalize=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
 const list=engine.catalogo(st.sede).filter(v=>(!filter||v.accion==='comprar')&&normalize([v.producto,v.variante,...meta[v.sku]].join(' ')).includes(normalize(search)))
 const lines=['A1','C1','R1','L1','F1','A2','R2'].map(k=>list.find(v=>v.sku===k)).filter(Boolean)
 if(!lines.length)return empty('SearchX','Sin coincidencias','Prueba con otro nombre o cambia de tienda.',search||filter?'clear-search':'stores',search||filter?'Ver todos':'Cambiar tienda')
 return `<div class="grid">${lines.map(v=>button('product',`<div class="catalog-photo">${photo(v.sku)}</div>${pill(v)}<strong>${title(v.sku)}</strong><small>${subtitle(v.sku)}${v.accion==='otra_tienda'?` · ${str(v.otras[0]?.nombre)}`:''}</small><b>${money(v.precio)}${i('ChevronRight',15)}</b>`,'tile',v.sku)).join('')}</div>`
}


function stockDetail(v){
 const current=store(st.sede)
 const config=variant(v.sku)
 if(v.accion==='reserva_cerrada'){
   const reason=!config.lote.activo?'Reservas en pausa':config.lote.fecha<snap.hoy?'Periodo de reserva finalizado':v.stock==null?'Inventario por confirmar':'Cupos agotados'
   return `<div class="stock-info neutral">${i('Clock3',22)}<div><strong>${reason}</strong><small>En ${current} este producto solo se ofrece por reserva.</small></div></div>`
 }
 if(v.accion==='reservar'&&(v.soloReserva||v.pagoAlLlegar)){
   const pay=v.pagoAlLlegar?'Sin adelanto. Paga cuando llegue a GUUAO, antes del despacho.':'Pagas al reservar. Despachamos cuando llegue tu unidad.'
   return `<div class="stock-info ${v.soloReserva?'teal':'orange'}">${i('CalendarClock',22)}<div><strong>Reserva en ${current}</strong><small>${date(v.oferta.fecha)} · ${v.cupo} ${v.cupo===1?'cupo':'cupos'}</small><small>${pay}</small></div></div>`
 }
 const full=config.lote?.activo&&includesShop(config.lote.sedes,v.tienda)&&!v.cupo&&v.stock===0&&config.lote.fecha>=snap.hoy
 const loc=full?`Reservas agotadas en ${current}`:v.accion==='comprar'?`${nUnits(v.stock)} en ${current}`:v.accion==='reservar'?`Reserva en ${current}`:v.accion==='sin_dato'?'Por verificar':`Agotado en ${current}`
 const meta=v.accion==='reservar'?`Llegada estimada el ${date(v.oferta.fecha)} · ${v.cupo} ${v.cupo===1?'cupo':'cupos'}`:
   v.accion==='sin_dato'?'Consulta otra tienda mientras se actualiza la disponibilidad.':
   v.accion==='comprar'?`${st.entrega} disponible hoy`:
   v.otras.length?`Disponible en ${str(v.otras[0].nombre)}${v.otras.length>1?' y otras tiendas':''}`:
   v.permiteAviso?(selectedMsg()?'Te avisaremos en tu cuenta al reponer esta variante.':'Activa un aviso para saber cuándo vuelve a esta tienda.'):'Vuelve más tarde para consultar disponibilidad.'
 const [tone,ic]=({reservar:['orange','CalendarClock'],comprar:['green','PackageCheck'],otra_tienda:['blue','MapPin'],avisar:['purple','Bell']})[v.accion]||['neutral','Clock3']
 return `<div class="stock-info ${tone}">${i(ic,23)}<div><strong>${loc}</strong><small>${meta}</small></div></div>`
}
function watch(v,main=false){
 if(!v.permiteAviso)return ''
 const on=selectedMsg()
 return on?button('messages',`${i('BellRing',18)} Aviso activo · Ver en mi cuenta`,'active-watch full'):
   button('subscribe',`${i('BellPlus',18)} Avísame cuando vuelva`,main?'primary full':'text-btn full')
}
function detail(){
 const v=info()
 if(!v.visible)return missing()
 const colors=engine.catalogo(st.sede).filter(x=>variant(x.sku).producto===variant(st.sku).producto)
 const controls=colors.length>1?`<div class="swatches" role="group" aria-label="Color"><span>Color</span>${colors.map(c=>button('color',`<b class="${c.sku}"></b>${str(c.variante)}`,'swatch',c.sku,'',ariaOn(c.sku===st.sku))).join('')}</div>`:`<div class="model-detail">${str(meta[st.sku][1])} · ${subtitle(st.sku)}</div>`
 const local=v.accion==='comprar',book=v.accion==='reservar',remote=v.otras.length>0
 const action=v.accion==='reserva_cerrada'?button('home','Volver al catálogo','outline full'):book?button('reserve',`${i('CalendarCheck',20)} ${v.pagoAlLlegar?'Reservar':'Reservar y pagar'}`,'primary full'):
   local?button('add',`${i('ShoppingCart',20)} Agregar al carrito`,'primary full'):
   remote?button('change',`Ver en ${str(v.otras[0].nombre)} ${i('ArrowRight',19)}`,'primary full',v.otras[0].id):
   v.permiteAviso?watch(v,true):button('stores','Consultar otras tiendas','outline full')
 const other=(book||local)&&remote?button('change',`${i('Store',16)} También en ${str(v.otras[0].nombre)}`,'text-btn full',v.otras[0].id):''
 const o=activeRes().filter(x=>x.tienda===st.sede).at(-1)
 const tracker=o?button('order',`${i('Package',19)}<span>Reserva ${str(o.id)} · ${({pagada:'Pagada',confirmada:'Confirmada',pendiente_pago:'Pendiente de pago',lista:'Asignada'})[o.estado]}</span>${i('ChevronRight',16)}`,'mini-order',o.id):''
 return `${locationPicker()}<div class="toolbar">${button('home',`${i('ChevronLeft',18)} Catálogo`,'back-catalog')}${iconBtn('search','Search','Buscar productos')}${cartBtn()}</div>
  <div class="scroller detail">
   <div class="hero ${st.sku}">${pill(v)}${photo(st.sku,'shot')}</div>
   <div class="title-price"><h2>${title(st.sku)}</h2><strong>${money(v.precio)}</strong></div>
   ${controls}
   ${stockDetail(v)}${tracker}${other}
  </div>
  <div class="sticky-actions">${action}${local&&amountItems()?button('cart',`Ver carrito (${amountItems()}) ${i('ChevronRight',17)}`,'text-btn full'):''}${book||remote?watch(v):''}</div>`
}
function stores(){
 const v=variant(st.sku)
 const show=previous==='product'&&!!v
 return `${subhead('Elige tu tienda','back')}
  <div class="scroller padded">
  ${show?`<div class="product-mini">${photo(v.sku,'thumb')}<div><strong>${title(v.sku)}</strong><small>${subtitle(v.sku)}</small></div></div>`:''}
  <p class="caption">Revisa ${show?'la disponibilidad y ':''}los cambios en tu carrito antes de confirmar.</p>
  ${[...new Set(snap.tiendas.map(t=>t.region))].map(region=>`<h3 class="group-heading">${str(region)}</h3>${snap.tiendas.filter(t=>t.region===region).map(t=>{
    const d=info(st.sku,t.id)
    const on=st.sede===t.id,txt=!show?on?'Tu tienda actual':'Ver productos':d.visible?d.accion==='comprar'?`${nUnits(d.stock)} · ${money(d.precio)}`:d.accion==='reservar'?`${d.soloReserva?'Solo reserva':'Reserva'} · ${money(d.precio)}`:d.accion==='reserva_cerrada'?'Reservas cerradas':d.accion==='sin_dato'?'Por verificar':'Sin unidades':'Fuera del catálogo'
    return button(on?'back':'change',`${i('Store',21)}<span><strong>${str(t.nombre)}</strong><small>${txt}</small></span>${i(on?'CircleCheck':'ChevronRight',20)}`,'row-link'+(on?' current':''),t.id)
  }).join('')}`).join('')}
  </div>`
}
function changeReview(){
 const rev=comparison
 const lineItems=rev.lineas.length?`<div class="lines">${rev.lineas.map(l=>`<div class="unit-line">${photo(l.sku,'thumb')}<span class="flex1"><strong>${title(l.sku)} × ${l.cantidad}</strong><small>${!l.disponible?'Se guarda para revisar':l.antes===l.ahora?`Se mantiene en ${money(l.ahora)}`:`${l.antes==null?'Vuelve al carrito':money(l.antes)} → ${money(l.ahora)}`}</small></span>${i(l.disponible?'Check':'Info',18)}</div>`).join('')}</div>`:'<p>El carrito de compras está vacío.</p>'
 const v=info(st.sku,rev.hacia)
 return `${subhead('Cambio de tienda','back')}<div class="scroller padded">
   <div class="switch-header"><span>${store(rev.desde)}</span>${i('ArrowRight',19)}<b>${store(rev.hacia)}</b></div>
   ${v.visible&&productReturn==='product'?`<div class="unit-line">${photo(v.sku,'thumb')}<span class="flex1"><strong>${title(v.sku)} · ${money(v.precio)}</strong><small>${v.accion==='comprar'?`Disponible en ${store(v.tienda)} · ${nUnits(v.stock)}`:state(v)[0]}</small></span></div>`:''}
   <div class="block"><h3>Tu carrito</h3>${lineItems}${st.guardados.length?'<p>Los productos guardados se conservan.</p>':''}</div>
   <div class="stock-info neutral">${i('Info',19)}<small>Tus pedidos y tus avisos seguirán en la tienda original. No se hará ningún traslado.</small></div>
   </div><div class="sticky-actions">${button('confirm-change','Confirmar cambio','primary full')}${button('back','Mantener mi tienda','text-btn full')}</div>`
}
function lineTotal(lines){return lines.reduce((total,x)=>total+x.precio*x.cantidad,0)}
function cartLines(){
 return st.carrito.map(({sku,cantidad})=>{
 const v=info(sku)
 return {sku,cantidad,precio:v.precio??0,visible:v.visible,valid:hasStock(sku,st.sede,cantidad)}
 })
}
function counter(id,n,max=99,lower=1,key=''){
 return `<span class="counter">${button(id+'-minus',i('Minus',16),'',key,'Quitar una unidad',disabled(n<=lower))}<b>${n}</b>${button(id+'-plus',i('Plus',16),'',key,'Añadir una unidad',disabled(n>=max))}</span>`
}
function cart(){
 const live=cartLines()
 const valid=live.length>0&&live.every(x=>x.valid)
 const saved=st.guardados.map(x=>`<div class="unit-line">${photo(x.sku,'thumb')}<span class="flex1"><b>${title(x.sku)} × ${x.cantidad}</b><small>${hasStock(x.sku,st.sede,x.cantidad)?button('bring-back','Devolver al carrito','text-btn small',x.sku):'Sin unidades suficientes en esta tienda'}</small></span>${iconBtn('forget','X','Quitar de guardados',x.sku)}</div>`).join('')
 return `${subhead('Mi carrito','home')}<div class="scroller padded">
 ${!live.length&&!saved?empty('ShoppingCart','Tu carrito está vacío','Explora el catálogo para comprar lo que esté disponible hoy.'):`
 ${row('stores','Store',store(st.sede),`${st.entrega} · Cambiar tienda`)}
 ${live.length?'':'<p class="caption">Tu carrito está vacío. Puedes recuperar los productos guardados.</p>'}
 ${live.map(l=>`<div class="basket-item">${photo(l.sku,'thumb')}<div class="flex1"><strong>${title(l.sku)}</strong><small>${subtitle(l.sku)}${l.valid?' · '+money(l.precio):info(l.sku).soloReserva?' · Solo reserva, retira del carrito':' · Revisa la disponibilidad'}</small><div class="split">${counter('qty',l.cantidad,info(l.sku).soloReserva?0:info(l.sku).stock||0,1,l.sku)}${iconBtn('remove','Trash2','Quitar del carrito',l.sku)}</div></div><b>${l.valid?money(l.precio*l.cantidad):'—'}</b></div>`).join('')}
 ${saved?`<h3 class="group-heading">Guardados para revisar</h3>${saved}`:''}
 ${button('home','Seguir comprando','text-btn full')}`}
 </div>
 ${live.length?`<div class="sticky-actions">${valid?`<div class="split total"><span>Total</span><b>${money(lineTotal(live))}</b></div>`:'<p class="caption">Retira o ajusta las líneas que no estén disponibles.</p>'}${button('checkout','Continuar al pago','primary full','','',disabled(!valid))}</div>`:''}`
}
function lineSummary(lines){
 return join(lines.map(l=>`<div class="unit-line">${photo(l.sku,'thumb')}<div class="flex1"><strong>${title(l.sku)}</strong><small>${subtitle(l.sku)} · ${nUnits(l.cantidad)}</small></div><b>${money(l.cantidad*l.precio)}</b></div>`))
}
function checkout(){
 const pay=basketPay
 const b=!!pay.oferta, delayed=!!pay.oferta?.pagoAlLlegar, arrived=!!pay.saldo
 const total=lineTotal(pay.lineas)
 const heading=arrived?'Pagar mi reserva':b?'Revisa tu reserva':'Revisa tu compra'
 const summary=arrived?'GUUAO ya recibió y apartó tu unidad. Al completar el pago se habilita el despacho.':
   b?`Llegada estimada a GUUAO el <strong>${date(pay.oferta.fecha)}</strong>. ${delayed?'Cuando llegue, podrás pagar desde Mis pedidos.':'Podrás seguir la asignación desde Mis pedidos.'}`:
   pay.entrega==='Retiro'?'Recoge tu compra al recibir la confirmación.':'Envío local incluido a tu dirección de ejemplo.'
 const policy=delayed?'Hoy confirmas un cupo sin adelanto. Pagarás cuando llegue la mercancía a GUUAO, antes del despacho. Puedes cancelar sin cargo mientras no hayas pagado.':
   b?'Puedes cancelar la reserva antes del despacho y recibir el reintegro completo simulado.':
   arrived?'Te cobraremos una sola vez. Si cancelas después del pago y antes del despacho, se reintegrará el importe simulado.':''
 const label=delayed?'Confirmar reserva':`${b||arrived?'Pagar reserva':'Pagar'} · ${money(total)}`
 return `${subhead(heading,arrived?'return-order':b?'product-back':'cart')}
 <div class="scroller padded">
 ${lineSummary(pay.lineas)}
 <div class="block">
 <h3>${str(pay.entrega)} · ${store(pay.tienda)}</h3>
 <p>${summary}</p>
 </div>
 <div class="block">
  <div class="payment-mode"><span>${i(delayed?'CalendarCheck':'WalletCards',23)}</span><div><b>${delayed?'Pago al llegar':'Pago de prueba'}</b><small>${delayed?'Reserva sin adelanto':'Sin cargos reales'}</small></div>${i('CircleCheck',19)}</div>
  <div class="split"><span>${pay.entrega}</span><span>Incluido</span></div>
  ${delayed?`<div class="split"><span>Pagas al llegar a GUUAO</span><b>${money(total)}</b></div>`:''}
  <div class="split total"><span>${arrived?'Saldo por pagar':'Pagas hoy'}</span><b>${money(delayed?0:total)}</b></div>
 </div>
 ${policy?`<p class="caption">${policy}</p>`:''}
 ${enableError?'<div class="stock-info orange">Pago rechazado en la simulación. Puedes intentarlo otra vez.</div>':''}
 </div><div class="sticky-actions">${button('pay',`${i(delayed?'CalendarCheck':'LockKeyhole',17)} ${label}`,'primary full')}
 ${delayed?'<div class="nothing-due">Solo simulación · Sin cargo hoy</div>':button('decline','Probar pago rechazado','text-btn full')}</div>`
}
function orderText(o){
 if(!o)return ['','neutral']
 const delayed=waitingArrival(o)&&(o.retrasada||o.prevista>o.promesa)
 if(delayed)return ['Fecha actualizada','orange']
 return ({
   confirmada:['Reserva confirmada','teal'],
   pagada:['Reserva pagada','orange'],
   pendiente_pago:['Pendiente de pago','orange'],
   lista:[o.tipo==='reserva'?(o.pagoAlLlegar?'Reserva pagada':'Unidad asignada'):'Compra pagada','green'],
   despachada:['Despachado','green'],cancelada:['Cancelado','neutral']
 })[o.estado]
}
function orders(){
 return `${subhead('Mis pedidos')}<div class="scroller padded">${client.pedidos.length?rowsForOrders():empty('Package','Aún no hay pedidos','Cuando compres o reserves un producto podrás seguirlo aquí.')}</div>`
}
function orderPage(){
 const o=client.pedidos.find(x=>x.id===selectedOrder)
 if(!o)return orders()
 const active=isOpen(o), assigned=o.estado==='lista', b=o.tipo==='reserva', cancelled=o.estado==='cancelada', delayed=waitingArrival(o)&&(o.retrasada||o.prevista>o.promesa)
 const due=awaitingPayment(o), unpaid=b&&!!o.pagoAlLlegar&&collected(o)===0
 const status=orderText(o)
 const pick=st.medios[o.id]!=='Envío'
 const end=pick?(b?'Enviado a la tienda':'Retiro completado'):'Enviado a tu domicilio'
 const despatched=pick?(b?`En camino a ${store(o.tienda)}. Espera el aviso de la tienda para retirar.`:`Retiro de ejemplo completado en ${store(o.tienda)}.`):'El pedido salió hacia tu domicilio de ejemplo.'
 const steps=o.pagoAlLlegar?['Reserva sin adelanto','Unidad asignada','Pago confirmado',end]:b?['Pago confirmado','Unidad asignada',end]:['Pago confirmado',end]
 const pos=o.estado==='despachada'?steps.length:assigned&&b?(o.pagoAlLlegar?3:2):due?2:1
 let current=despatched
 if(cancelled)current=unpaid?'Cancelaste tu reserva sin cargo.':'Cancelaste antes del despacho.'
 else if(due)current='Tu unidad llegó a GUUAO y está apartada. Paga el saldo para habilitar el despacho.'
 else if(assigned)current=b?(pick?'El almacén apartó tu unidad. Falta enviarla a la tienda. Espera el aviso para retirarla.':'El almacén apartó tu unidad para enviarla a tu domicilio.'):(pick?'La compra está pagada. Falta completar el retiro en la tienda.':'Tu compra está lista para preparar.')
 else if(active)current=`Llegada estimada a GUUAO el <b>${date(o.prevista||o.promesa)}</b>.${unpaid?' Pagarás al llegar la unidad, antes del despacho.':''}${delayed?` Antes se esperaba para el ${date(o.promesa)}. Puedes esperar o cancelar.`:''}`
 let action=button('home','Volver al catálogo','primary full')
 if(due)action=button('pay-later',`${i('WalletCards',19)} Pagar reserva · ${money(o.importe)}`,'primary full',o.id)
 else if(active)action=`<div class="demo-inline"><span>Demo</span>${assigned?button('dispatch',`${!b&&pick?'Simular retiro':'Simular despacho'} ${i('ArrowRight',16)}`,'',o.id):button('receive-order',`Simular llegada ${i('ArrowRight',16)}`,'',o.id)}</div>`
 return `${subhead(`Pedido ${str(o.id)}`,'orders')}<div class="scroller padded">
  <div class="order-state ${status[1]}"><span>${i(cancelled?'Undo2':due?'WalletCards':active?'PackageCheck':'Truck',24)}</span><div><h2>${status[0]}</h2><p>${current}</p></div></div>
  ${!cancelled?`<ol class="timeline">${steps.map((s,ix)=>`<li class="${ix<pos?'done':''}"><span>${ix<pos?i('Check',13):ix+1}</span>${s}</li>`).join('')}</ol>`:''}
  ${lineSummary(asList(o))}
  <div class="bill"><div class="split"><span>${str(st.medios[o.id]||'Retiro')}</span><b>${store(o.tienda)}</b></div>
  <div class="split"><span>${o.pagoAlLlegar?'Cobrado en la demo':'Pago simulado'}</span><b>${money(collected(o))}</b></div>
  ${unpaid&&active?`<div class="split"><span>Saldo pendiente</span><b>${money(o.importe)}</b></div>`:''}
  ${cancelled&&o.reintegro>0?`<div class="split green-ink"><span>Reintegro simulado</span><b>${money(o.reintegro)}</b></div>`:''}</div>
  ${active?button('cancel-order',`Cancelar ${b?'reserva':'compra'}`,'text-btn full',o.id):''}
  </div>
  <div class="sticky-actions">${action}</div>`
}
function messages(){
 const paused=client.pausados||[]
 const watched=[...client.avisos,...paused]
 return `${subhead('Mis avisos')}<div class="scroller padded">
 ${!watched.length&&!client.mensajes.length?empty('Bell','Aún no tienes avisos','Toca «Avísame cuando vuelva» en un producto agotado para recibir una notificación en esta cuenta.'):`<p class="caption">Cada aviso se activa una vez. No reserva unidades.</p>`}
 ${client.mensajes.length?`<h3 class="group-heading">Notificaciones</h3>${join([...client.mensajes].reverse().map(m=>button('read',`${photo(m.sku,'thumb')}<span class="flex1"><b>${!m.leido?'<span class="active-dot"></span> ':''}Volvió a ${store(m.tienda)}</b><small>${title(m.sku)} · ${subtitle(m.sku)}</small><small>${date(m.fecha)} · ${hasStock(m.sku,m.tienda)?'Ver disponibilidad':'Ya no está disponible'}</small></span>${i('ChevronRight',18)}`,'order-line',m.id)))}`:''}
 ${watched.length?`<h3 class="group-heading">Sigues esperando</h3>${watched.map(m=>`<div class="notice-item"><div class="unit-line">${photo(m.sku,'thumb')}<span class="flex1"><b>${title(m.sku)}</b><small>${subtitle(m.sku)} · ${store(m.tienda)}</small>${m.motivo==='solo_reserva'?'<small>La tienda solo admite reservas.</small>':''}</span><span class="pill ${paused.includes(m)?'neutral':'green'}">${paused.includes(m)?'En pausa':'Activo'}</span></div><div class="split">${button('unsubscribe','Cancelar aviso','text-btn small',`${m.sku}@${m.tienda}`)}${!paused.includes(m)?button('simulate-alert','Simular reposición','demo-link',`${m.sku}@${m.tienda}`):''}</div></div>`).join('')}`:''}</div>`
}
function profile(){
 return `${subhead('Mi cuenta')}<div class="scroller padded"><div class="profile"><span>C</span><div><h2>Hola, Camila</h2><p>Cuenta de demostración</p></div></div>
 ${row('orders','Package','Mis pedidos',`${pendingOrders().length} en curso`)}
 ${row('messages','Bell','Mis avisos',`${client.avisos.length} activos · ${missed()} sin leer`)}
 ${row('cart','ShoppingCart','Mi carrito',`${amountItems()} productos`)}
 ${row('stores','Store','Mi tienda',store(st.sede))}
 ${row('demo','SlidersHorizontal','Configurar la demo','Visibilidad, reservas y reposiciones')}
 <p class="caption">${saving?'El ejemplo se guarda en este navegador.':'Esta sesión no admite guardado.'} No se realizan cobros ni envíos reales.</p>
 </div>`
}


function selectProduct(){
 return `<div class="sku-picker">${photo(st.sku,'thumb')}<label class="flex1"><span>Producto y variante</span>
 <select id="sku" aria-label="Producto y variante">${snap.variantes.map(v=>`<option value="${str(v.sku)}"${v.sku===st.sku?' selected':''}>${title(v.sku)} · ${subtitle(v.sku)}</option>`).join('')}</select></label>${i('ChevronDown',17)}</div>`
}
function guideHint(){
 const v=info(),o=view==='order'?pendingOrders().find(x=>x.id===selectedOrder):activeRes()[0],m=client.mensajes.filter(m=>m.sku===st.sku&&!m.leido).at(-1)
 let heading='',txt='',action='',label='',val=''
 if(view==='checkout'){
   heading=basketPay?.oferta?.pagoAlLlegar?'Confirma sin pagar':'Confirma el pago de prueba';txt=basketPay?.oferta?.pagoAlLlegar?'La reserva ocupa un cupo. El cobro se habilita al recibir la unidad en GUUAO.':'Comprueba el importe, la sede y la entrega en GUUAO App.'
 }else if(view==='order'&&pendingOrders().some(p=>p.id===selectedOrder&&p.estado==='lista')){
   heading='Todo listo para despachar';txt='Simula la salida y revisa el seguimiento en Mis pedidos.';action='dispatch';val=selectedOrder;label='Simular despacho'
 }else if(awaitingPayment(o)){
   heading='Unidad apartada';txt='El cliente debe completar el pago desde su pedido antes del despacho.';action='pay-later';val=o.id;label='Ver pago pendiente'
 }else if(waitingArrival(o)){
   heading='La reserva tiene prioridad';txt='La primera unidad que llegue se asignará a la reserva más antigua.';action='receive-order';val=o.id;label='Simular llegada'
 }else if(o&&o.estado==='lista'){
   heading='Unidad asignada';txt='Ya puedes simular el despacho desde el almacén.';action='dispatch';val=o.id;label='Simular despacho'
 }else if(v.visible&&v.soloReserva){
   heading=v.accion==='reservar'?'Solo reserva en '+store(st.sede):'Reservas cerradas';txt=(v.stock>0?`Hay ${nUnits(v.stock)} en tienda. `:'')+(v.accion==='reservar'?'Solo puedes apartar una unidad del próximo lote.':'La venta directa sigue bloqueada al cerrar las reservas.');action='tab';val='configurar';label='Editar las reglas'
 }else if(m){
   heading='Hay un aviso nuevo';txt=`La reposición en ${store(m.tienda)} generó un aviso en tu cuenta.`;action='messages';label='Ver avisos'
 }else if(!v.visible){
   heading='El producto está oculto';txt=`Cambia la configuración o elige otra tienda para verlo.`;action='tab';val='configurar';label='Revisar visibilidad'
 }else if(selectedMsg()){
   heading='Tu aviso está activo';txt='Simula una entrada y revisa el aviso en tu cuenta.';action='simulate-alert';val=`${st.sku}@${st.sede}`;label='Simular reposición'
 }else if(v.accion==='reservar'){
   heading='Prueba la reserva';txt=`Hay ${v.cupo} ${v.cupo===1?'cupo':'cupos'} para reservar en ${store(st.sede)}. ${v.pagoAlLlegar?'Confirma sin adelanto y simula la llegada.':'Paga en la app y simula la llegada.'}`;action='tab';val='configurar';label='Editar las reglas'
 }else if(v.accion==='otra_tienda'){
   heading='Prueba el cambio de sede';txt=`Solo ${str(v.otras[0].nombre)}${v.otras.length>1?' y otras sedes tienen':' tiene'} unidades. Cambia de tienda en la app.`;action='tab';val='configurar';label='Editar la visibilidad'
 }else if(v.accion==='avisar'){
   heading='Prueba el aviso en tu cuenta';txt='Activa «Avísame cuando vuelva» y simula la reposición en la misma sede.';action='tab';val='inventario';label='Ver inventario'
 }else if(v.accion==='comprar'){
   heading='Ya se puede comprar';txt=`Quedan ${nUnits(v.stock)} en ${store(st.sede)}. Prueba la compra o simula el agotamiento.`;action='tab';val='inventario';label='Ver inventario'
 }else{
   heading='Configura el siguiente paso';txt='Revisa la visibilidad y los permisos de esta sede.';action='tab';val='configurar';label='Revisar reglas'
 }
 return `<div class="hint"><div><b>${heading}</b><p>${txt}</p></div>${action?button(action,`${label} ${i('ArrowRight',15)}`,'hint-btn',val):''}</div>`
}
function scenePanel(){
 return `<div class="scenarios">${Object.entries(cases).map(([k,v])=>button('scene',`<span class="scenario-icon">${i(v.icon,23)}</span><span class="flex1"><b>${v.title}</b><small>${v.line}</small></span><span class="scenario-state">${k===st.case?i('Check',15):i('ChevronRight',17)}</span>`,'scenario '+k,k,'',ariaOn(st.case===k))).join('')}</div>${guideHint()}`
}
const includesShop=(rule,id)=>rule==='todas'||(rule?.region?shop(id)?.region===rule.region:rule?.tiendas?.includes(id))
function beginDraft(single=false){
 const v=variant(st.sku),l=v.lote,scope=single?v.alcance:product(st.sku).alcance
 const mode=scope==='todas'?'todas':scope?.region?'margarita':'manual'
 draft={sku:st.sku,mode,single,manual:scope?.tiendas?.slice()||['N','S'],active:!!l?.activo,only:!!l?.soloReserva,later:!!l?.pagoAlLlegar,alerts:v.avisos,
   authorized:l?snap.tiendas.filter(t=>includesShop(l.sedes,t.id)).map(t=>t.id):[st.sede],
   qty:l?.unidades||4,date:l?.fecha||plusDays(snap.hoy,9),dirty:false}
}
function draftScope(){return draft.mode==='todas'?'todas':draft.mode==='margarita'?{region:'Margarita'}:{tiendas:draft.manual}}
function visibleForDraft(t){
 const v=variant(st.sku)
 return includesShop(draftScope(),t.id)&&includesShop(draft.single?product(st.sku).alcance:v.alcance,t.id)
}
function toggle(key,txt,descr,on){
 return `<label class="switch-row"><span><b>${txt}</b>${descr?`<small>${descr}</small>`:''}</span><input type="checkbox" role="switch" data-flag="${key}" id="config-${key}" ${checked(on)}></label>`
}
function shopChecks(field){
 return `<div class="shop-checks">${snap.tiendas.map(t=>{
 const eligible=field==='manual'||visibleForDraft(t)
 return `<label><input type="checkbox" data-group="${field}" value="${str(t.id)}"${disabled(!eligible)}${checked(eligible&&draft[field].includes(t.id))}><span>${str(t.nombre)}<small>${str(t.region)}</small></span></label>`
 }).join('')}</div>`
}
function configPanel(){
 if(!draft||draft.sku!==st.sku)beginDraft()
 const v=variant(st.sku)
 const visible=snap.tiendas.filter(visibleForDraft)
 const allowed=visible.filter(t=>draft.authorized.includes(t.id))
 const colors=snap.variantes.filter(a=>a.producto===v.producto).length>1
 const sList=visible.map(t=>str(t.nombre)).join(', ')
 const mode=[['todas','Todas'],['margarita','Margarita'],['manual','Elegir tiendas']]
 return `<div class="config-editor">
 ${selectProduct()}
 <fieldset><legend>¿Dónde se verá el producto?</legend>
 ${colors?`<div class="split model-row"><span>${draft.single?'Solo '+subtitle(st.sku):'Todos los colores'}</span>${button('toggle-level',draft.single?'Editar producto':'Editar solo '+subtitle(st.sku),'text-btn small')}</div>`:''}
 <div class="segments">${mode.map(([k,v])=>button('scope',v,'',k,'',ariaOn(draft.mode===k))).join('')}</div>
 ${draft.mode==='manual'?shopChecks('manual'):''}
 <p class="subtle">${visible.length?`Visible en ${visible.length} de ${snap.tiendas.length} · ${sList}`:'Oculto en todas las tiendas.'}</p>
 ${draft.mode==='margarita'&&!shop('M')?button('new-store',`${i('Plus',14)} Simular otra sede de Margarita`,'text-btn small'):''}
 </fieldset>
 <fieldset><legend class="sr">Reserva de ${title(st.sku)}</legend>
 ${toggle('active','Permitir reservas',draft.active?'Aplica a esta variante en las tiendas elegidas.':v.lote?.activo?'Al guardar, vuelve la venta normal según el inventario.':'Activa cupos, tiendas y condiciones de pago.',draft.active)}
 ${draft.active?`<div class="reserve-edit">
 <div class="reserve-prefs">${toggle('only','Solo reserva','Bloquea la compra directa incluso con existencias.',draft.only)}${toggle('later','Pago al llegar','Cobrar al llegar a GUUAO, antes del despacho.',draft.later)}</div>
 <div class="fields"><label>Cupo del lote<input type="number" min="1" max="9999" step="1" inputmode="numeric" id="quota" value="${str(draft.qty)}"></label>
 <label>Llegada estimada<input type="date" id="arrival" min="${str(snap.hoy)}" value="${str(draft.date)}"></label></div>
 <b class="mini-title">Tiendas que aceptan la reserva</b>${shopChecks('authorized')}
 <p class="subtle"><output id="date-label" for="arrival">Llegada el ${draft.date?date(draft.date):'día por definir'}</output> · ${allowed.length?`Lote para ${allowed.length} ${allowed.length===1?'tienda':'tiendas'}.`:'Elige al menos una tienda visible.'} ${v.recibidas?`Ya se recibieron ${v.recibidas}.`:''}</p></div>`:''}
 </fieldset>
 <fieldset><legend class="sr">Aviso en la cuenta</legend>${toggle('alerts','Ofrecer «Avísame»',draft.active&&draft.only?'Los avisos se pausan en las tiendas con solo reserva.':'Notificar solo cuando queden unidades libres.',draft.alerts)}</fieldset>
 <div class="config-save">${button('save',`${i('Check',17)} Guardar cambios`,'dark full')}${mobile.matches?button('close-demo','Volver a la tienda','text-btn full'):''}</div>
 </div>`
}
function commitDraft(){
 const scope=draftScope(), v=variant(st.sku),allowed=snap.tiendas.filter(t=>visibleForDraft(t)&&draft.authorized.includes(t.id))
 if(draft.active){
   if(!allowed.length){notify('Selecciona una tienda visible para reservar o desactiva las reservas.');return}
   if(!Number.isSafeInteger(Number(draft.qty))||draft.qty<1||draft.qty>9999){notify('Elige un cupo de 1 a 9.999 unidades.');return}
   if(!draft.date||draft.date<snap.hoy){notify('Elige una fecha de llegada válida.');return}
 }
 const patch={avisos:draft.alerts}
 if(draft.single)patch.alcance=scope
 if(draft.active)patch.lote={id:v.lote?.id||`LT-${v.sku}`,fecha:draft.date,unidades:Number(draft.qty),activo:true,soloReserva:draft.only,pagoAlLlegar:draft.later,sedes:{tiendas:allowed.map(t=>t.id)}}
 else if(v.lote)patch.lote={activo:false,soloReserva:false,pagoAlLlegar:false}
 const next=crearMotor(engine.exportar())
 if(!draft.single)next.publicar(v.producto,scope)
 next.configurar(v.sku,patch)
 engine=next
 const single=draft.single
 save()
 beginDraft(single)
 view='product';menuOpen=false;paneHash();render({start:true})
 notify(info().visible?'Cambios guardados en la demo.':`Guardado. Ya no se ve en ${shop(st.sede).nombre}.`)
}
function remaining(v){return v.lote?Math.max(0,v.lote.unidades-v.recibidas):0}
function inventoryPanel(){
 const v=variant(st.sku)
 if(!shop(intake))intake=st.sede
 const stock=v.stock[intake]
 const eligible=remaining(v)
 const orders=pendingOrders().filter(o=>asList(o).some(l=>l.sku===st.sku))
 const waiting=orders.filter(waitingArrival)
 const max=eligible||99
 amount=Math.max(1,Math.min(max,amount))
 return `<div class="inventory-editor">
 ${selectProduct()}
 <div class="section-mini"><h3>${v.lote?.soloReserva?'Unidades físicas por tienda':'Unidades libres por tienda'}</h3><small>Elige una sede</small></div>
 <div class="stock-list">${snap.tiendas.map(t=>button('intake-store',`<span><b>${str(t.nombre)}</b><small>${str(t.region)}${info(st.sku,t.id).visible?(info(st.sku,t.id).soloReserva?' · Solo reserva':''):' · Oculto'}</small></span><strong>${v.stock[t.id]??'—'}</strong>`,'stock-store',t.id,'',ariaOn(t.id===intake))).join('')}</div>
 ${eligible?`<p class="subtle">Lote central · ${eligible} por recibir · ${waiting.length} ${waiting.length===1?'reservada':'reservadas'} · ${eligible-waiting.length} ${eligible-waiting.length===1?'cupo libre':'cupos libres'}</p>`:''}
 ${stock==null?`<p class="subtle">Inventario sin confirmar. Registra un conteo inicial antes de recibir productos.</p>${button('clear-stock','Confirmar conteo de cero','outline full')}`:`<div class="receive-block"><div><b>Simular llegada</b><small>${eligible?'Primero las reservas. El resto va a '+store(intake)+'.':`En ${store(intake)}`}</small></div>${counter('amount',amount,max)}</div>
 ${button('receive',`${i('PackagePlus',19)} Recibir ${nUnits(amount)}`,'dark full')}${stock>0?button('clear-stock',`Simular agotamiento en ${store(intake)}`,'text-btn full'):''}`}
 ${st.last?.sku===st.sku?`<div class="stock-info green compact">${i('CircleCheck',18)}<small>${str(st.last.detail)}</small></div>`:''}
 ${orders.length?`<div class="section-mini orders"><h3>Pedidos por atender</h3><small>${orders.length}</small></div>${orders.map(o=>`<div class="shipment"><span>${str(o.id)} · ${store(o.tienda)}<small>${waitingArrival(o)?`En espera · ${date(o.prevista)}`:awaitingPayment(o)?'Pendiente de pago':'Listo para despacho'}</small></span>${o.estado==='lista'?button('dispatch','Despachar','mini-dark',o.id):awaitingPayment(o)?button('order','Ver pedido','mini-dark',o.id):button('delay','Simular atraso','demo-link',o.id)}</div>`).join('')}`:''}
 </div>`
}
function side(){
 const scroll=panel.scrollTop
 panel.dataset.tab=tab
 panel.innerHTML=`<div class="panel-body">
 <div class="brand-row">${logo()}<span class="demo-tag">Demo</span>${button('reset',`${i('RotateCcw',16)} Reiniciar`,'reset')}${iconBtn('close-demo','X','Cerrar demo','','mobile-only')}</div>
 <h1>Disponibilidad<br class="large-break"> por tienda<span>.</span></h1>
 <nav class="switch-nav" aria-label="Demo">${[['recorridos','Recorridos','CirclePlay'],['configurar','Configurar','SlidersHorizontal'],['inventario','Inventario','Boxes']].map(([k,v,ic])=>button('tab',`${i(ic,17)} ${v}`,'',k,'',tab===k?'aria-current="page"':'')).join('')}</nav>
 <div class="panel-content">${tab==='recorridos'?scenePanel():tab==='configurar'?configPanel():inventoryPanel()}</div>
 <div class="footnote">${i('Info',14)}<span>Datos y pagos simulados. ${saving?'Los cambios se guardan en este navegador.':'Sin guardado local en esta sesión.'}</span></div>
 </div>`
 panel.scrollTop=scroll
 panel.classList.toggle('is-open',menuOpen)
 panel.inert=mobile.matches&&!menuOpen
 stage.inert=mobile.matches&&menuOpen
}


function overlay(){
 if(!modal){sheets.replaceChildren();return}
 const order=client.pedidos.find(o=>o.id===target)
 const table={
  reset:['RotateCcw','¿Reiniciar la demo?','Se borrarán los pedidos, los avisos, el carrito y los cambios de este ejemplo en tu navegador.','reset-ok','Reiniciar demo'],
  cancel:collected(order)>0?['Undo2','¿Cancelar este pedido?',`Se reintegrarán ${money(collected(order))} en la simulación. El pedido quedará cancelado.`,'cancel-ok','Cancelar y reintegrar']:['Undo2','¿Cancelar esta reserva?',awaitingPayment(order)?'Se liberará la unidad asignada. No se ha realizado ningún cobro.':'Se liberará el cupo. No se ha realizado ningún cobro.','cancel-ok','Cancelar reserva'],
  alert:['BellRing','Aviso activado',`Recibirás un aviso en tu cuenta cuando vuelva ${title(st.sku)} en ${subtitle(st.sku)} a ${store(st.sede)}. El aviso no aparta una unidad.`,'messages','Ver mis avisos'],
  add:['ShoppingCart','Producto agregado',`${title(st.sku)} · ${store(st.sede)}. Tu carrito contiene ${nUnits(amountItems())}.`,'cart','Ver carrito']
 }
 const [ic,h,p,a,label]=table[modal]
 sheets.innerHTML=`<div class="shade"><div class="sheet" role="dialog" aria-labelledby="sheet-title" aria-modal="true"><span class="icon-spot">${i(ic,26)}</span>
 <h2 id="sheet-title">${h}</h2><p>${p}</p>
 ${button(a,label,'primary full')}${button('dismiss',modal==='cancel'?'Conservar el pedido':modal==='reset'?'Volver':'Seguir viendo el producto','text-btn full')}</div></div>`
}
function render(opts={}){
 const y=opts.start?0:app.querySelector('.scroller')?.scrollTop||0
 const x=opts.panelStart?0:panel.scrollTop
 const views={product:detail,home:shopHome,stores,change:changeReview,orders,order:orderPage,account:profile,messages,cart,checkout}
 const content=views[view]()
 app.innerHTML=`${header()}${content}${['checkout','change'].includes(view)?'':tabs()}`
 app.dataset.view=view
 app.querySelector('.scroller')?.scrollTo(0,y)
 side()
 panel.scrollTop=x
 stage.inert=!modal&&mobile.matches&&menuOpen
 panel.inert=Boolean(modal)||mobile.matches&&!menuOpen
 app.inert=!!modal
 overlay()
 if(modal)sheets.querySelector('button')?.focus({preventScroll:true})
 else if(opts.start&&!menuOpen){
   app.focus({preventScroll:true})
 }
 if(menuOpen&&mobile.matches&&opts.panelStart)panel.focus({preventScroll:true})
}
function show(v,opts={}){
 modal='';view=v;menuOpen=false
 if(v==='home'&&!opts.keep){search='';filter=''}
 save();paneHash();render({start:true,panelStart:!!opts.panelStart})
}
function ask(value,id=''){
 menuOpen=false;modal=value;target=id;modalFocus=document.activeElement?.dataset?.action
 render()
}
function paneHash(){
 const target=mobile.matches&&!menuOpen?st.case:tab==='recorridos'?st.case:tab
 if(location.hash!=='#'+target)history.replaceState(null,'','#'+target)
}
function scene(key,fromHash=false){
 st.case=key;st.sku=cases[key].sku
 tab='recorridos';draft=null;intake=st.sede;amount=1;search='';filter=''
 show('product',{panelStart:true})
}
function changeTab(value){
 const changed=tab!==value
 tab=value
 if(mobile.matches)menuOpen=true
 if(value==='configurar'&&(!draft||draft.sku!==st.sku))beginDraft()
 if(value==='inventario'&&changed){intake=st.sede;amount=1}
 paneHash();side();panel.scrollTop=0
 if(mobile.matches)panel.focus({preventScroll:true})
}
function goHash(){
 const key=location.hash.substring(1)
 if(Object.hasOwn(cases,key)){scene(key,true);return}
 view='product'
 if(key==='configurar'||key==='inventario'){tab=key;menuOpen=mobile.matches}
 if(!key)tab='recorridos'
 save();paneHash();render({start:true,panelStart:true})
}
function updateSku(sku){
 st.sku=sku
 st.case=sceneFor(sku)
 intake=st.sede;amount=1;draft=null
}
function back(){
 if(view==='change'){
  if(previous==='stores'){view='stores';previous=productReturn;show('stores');return}
  show(previous||'product');return
 }
 if(view==='stores'){show(previous||'home',{keep:true});return}
 if(view==='order'){show('orders');return}
 if(view==='checkout'){show(basketPay?.saldo?'order':basketPay?.oferta?'product':'cart');return}
 if(view==='product'){show('home',{keep:true});return}
 show('home')
}
function changeStore(id){
 productReturn=view==='stores'?previous:view
 previous=view
 comparison=engine.revisarCambio({desde:st.sede,hacia:id,carrito:st.carrito})
 show('change')
}
function savedItem(line){
 const prior=st.guardados.find(l=>l.sku===line.sku)
 if(prior)prior.cantidad+=line.cantidad
 else st.guardados.push({sku:line.sku,cantidad:line.cantidad})
}
function openProduct(sku){updateSku(sku);show('product')}
function addToBasket(sku,n=1){
 let item=st.carrito.find(l=>l.sku===sku)
 if(!hasStock(sku,st.sede,(item?.cantidad||0)+n)){notify('No hay más unidades disponibles para agregar.');return false}
 if(item)item.cantidad+=n
 else st.carrito.push({sku,cantidad:n})
 return true
}
function makePayment(reserve){
 const v=info()
 if(reserve&&v.accion!=='reservar'){notify('El producto ya no admite reservas.');return}
 const lines=reserve?[{sku:v.sku,cantidad:1,precio:v.precio}]:cartLines()
 if(!reserve&&(!lines.length||lines.some(l=>!l.valid))){notify('Revisa la disponibilidad del carrito.');return}
 basketPay={id:code('P'),cuenta:account,tienda:st.sede,entrega:st.entrega,oferta:reserve?{...v.oferta}:null,lineas:lines.map(({sku,cantidad,precio})=>({sku,cantidad,precio}))}
 enableError=false;show('checkout')
}
function openBalance(id){
 const order=client.pedidos.find(o=>o.id===id)
 if(!awaitingPayment(order)){notify('Este pedido no tiene un pago pendiente.');return}
 selectedOrder=id
 updateSku(order.sku)
 basketPay={id,saldo:id,cuenta:account,tienda:order.tienda,entrega:st.medios[id]||'Retiro',oferta:null,lineas:asList(order)}
 enableError=false;show('checkout')
}
function payOrder(ok){
 if(view!=='checkout'||!basketPay)return
 const h=basketPay
 const order=h.saldo?engine.pagarReserva({id:h.saldo,cuenta:account,aprobado:ok}):
   h.oferta?.pagoAlLlegar?engine.reservar({id:h.id,cuenta:account,oferta:h.oferta}):
   h.oferta?engine.reservar({id:h.id,cuenta:account,oferta:h.oferta,aprobado:ok}):
   engine.comprarCarrito({id:h.id,cuenta:account,tienda:h.tienda,carrito:h.lineas,aprobado:ok})
 st.medios[order.id]=h.entrega
 if(!h.oferta&&!h.saldo)st.carrito=[]
 selectedOrder=order.id;basketPay=null;enableError=false
 show('order')
}
function receive(id=st.sku,t=st.sede,n=1){
 const v=variant(id),before=client.mensajes.length
 const entry=engine.recibir({id:code('E'),sku:id,tienda:t,unidades:n,lote:remaining(v)>0?v.lote.id:undefined})
 reloadModel()
 const count=client.mensajes.length-before
 const detail=`${entry.asignadas.length===1?'1 unidad asignada':entry.asignadas.length+' unidades asignadas'} · ${entry.libres} ${info(id,t).soloReserva?(entry.libres===1?'sobrante':'sobrantes'):(entry.libres===1?'libre':'libres')} en ${shop(t).nombre} · ${count} ${count===1?'aviso':'avisos'}`
 st.last={sku:id,detail}
 amount=1
 save();return {entry,detail,count}
}
function simulateEntry(id){
 const o=client.pedidos.find(p=>p.id===id)
 if(!waitingArrival(o))return
 updateSku(o.sku)
 const res=receive(o.sku,o.tienda,1)
 selectedOrder=res.entry.asignadas[0]||id
 tab='inventario';intake=o.tienda
 show('order',{panelStart:true})
 notify(res.detail)
}
function simulateMessage(composite){
 const [id,t]=composite.split('@')
 const {count,detail}=receive(id,t,1)
 updateSku(id)
 if(count)show('messages')
 else {show(selectedOrder&&view==='order'?'order':'messages');notify(detail)}
}
function completeDispatch(id){
 engine.despachar({id,cuenta:account})
 selectedOrder=id;show('order')
}
function action(a,val){
 removeToast()
 if(a==='scene'){scene(val);return}
 if(a==='tab'){changeTab(val);return}
 if(a==='demo'){changeTab(mobile.matches?'recorridos':'configurar');return}
 if(a==='close-demo'){menuOpen=false;paneHash();render();app.querySelector('[data-action=demo]')?.focus({preventScroll:true});return}
 if(a==='reset'){ask('reset');return}
 if(a==='reset-ok'){
  const key=st.case
  st=blank();engine=crearMotor(base());selectedOrder='';basketPay=null;modal='';menuOpen=false;save()
  scene(key);notify('Ejemplo reiniciado.');return
 }
 if(a==='dismiss'){modal='';render();app.querySelector(`[data-action="${modalFocus}"]`)?.focus({preventScroll:true});return}
 if(a==='home'){show('home');return}
 if(a==='search'){show('home');document.getElementById('search').focus();return}
 if(a==='filter'||a==='clear-search'){filter=a==='filter'?!filter:false;if(a==='clear-search')search='';render({start:true});return}
 if(a==='back'){back();return}
 if(a==='product-back'){show('product');return}
 if(a==='product'||a==='color'){openProduct(val);return}
 if(a==='mode'){st.entrega=val;save();render();return}
 if(a==='stores'){if(view==='stores'){back();return}previous=view;show('stores');return}
 if(a==='change'){changeStore(val);return}
 if(a==='confirm-change'){
  const next=engine.confirmarCambio(comparison,true)
  st.sede=next.tienda;st.carrito=next.carrito;intake=st.sede
  next.porRevisar.forEach(savedItem)
  show(productReturn==='home'?'home':productReturn==='cart'?'cart':'product')
  notify(next.porRevisar.length?'Guardamos los productos que requieren revisión.':`Tienda seleccionada · ${shop(st.sede).nombre}`);return
 }
 if(['orders','messages','account','cart'].includes(a)){show(a);return}
 if(a==='order'){
  selectedOrder=val;const order=client.pedidos.find(p=>p.id===val)
  updateSku(asList(order)[0].sku);show('order');return
 }
 if(a==='reserve'||a==='checkout'){makePayment(a==='reserve');return}
 if(a==='pay-later'){openBalance(val);return}
 if(a==='return-order'){show('order');return}
 if(a==='pay'||a==='decline'){payOrder(a==='pay');return}
 if(a==='add'){if(addToBasket(st.sku)){save();ask('add')}return}
 if(a==='remove'){st.carrito=st.carrito.filter(l=>l.sku!==val);save();render();return}
 if(a==='forget'||a==='bring-back'){
  if(a==='forget'||addToBasket(val,st.guardados.find(l=>l.sku===val).cantidad))st.guardados=st.guardados.filter(l=>l.sku!==val)
  save();render();return
 }
 if(a==='qty-plus'||a==='qty-minus'){
  const line=st.carrito.find(l=>l.sku===val)
  if(a==='qty-plus')addToBasket(val);else if(line.cantidad>1)line.cantidad--
  save();render();return
 }
 if(a==='cancel-order'){ask('cancel',val);return}
 if(a==='cancel-ok'){
  engine.cancelar({id:target,cuenta:account})
  selectedOrder=target;show('order');return
 }
 if(a==='subscribe'){engine.avisar({cuenta:account,sku:st.sku,tienda:st.sede});save();ask('alert');return}
 if(a==='unsubscribe'){
   const [sku,tienda]=val.split('@')
   engine.quitarAviso({cuenta:account,sku,tienda});save();render();notify('Aviso cancelado.');return
 }
 if(a==='read'){
   const m=client.mensajes.find(x=>x.id===Number(val))
   const d=engine.abrirAviso({id:m.id,cuenta:account})
   updateSku(m.sku)
   if(st.sede!==m.tienda){view='product';changeStore(m.tienda)}
   else show('product')
   if(d.soloReserva)notify('Ahora esta tienda solo admite reservas para la variante elegida.');else if(!d.stock)notify('Estas unidades se agotaron. Vuelve a consultar la ficha.')
   return
 }
 if(a==='scope'){draft.mode=val;draft.dirty=true;side();return}
 if(a==='toggle-level'){beginDraft(!draft.single);side();return}
 if(a==='save'){commitDraft();return}
 if(a==='new-store'){
  if(!shop('M'))engine.altaTienda({id:'M',nombre:'Costa Azul',region:'Margarita'})
  save();render();notify('Se añadió Costa Azul sin inventario confirmado.');return
 }
 if(a==='intake-store'){intake=val;amount=1;side();return}
 if(a==='amount-plus'||a==='amount-minus'){amount+=a==='amount-plus'?1:-1;side();return}
 if(a==='receive-order'){simulateEntry(val);return}
 if(a==='simulate-alert'){simulateMessage(val);return}
 if(a==='receive'){
  const r=receive(st.sku,intake,amount)
  if(r.count){show('messages')}
  else if(r.entry.asignadas.length){selectedOrder=r.entry.asignadas[0];show('order')}
  else if(mobile.matches){show('product')}
  else render()
  notify(r.detail);return
 }
 if(a==='clear-stock'){
  engine.ajustar({sku:st.sku,tienda:intake,stock:0});st.last=null;save()
  if(mobile.matches)show('product');else render()
  notify(`Se registraron cero unidades libres en ${shop(intake).nombre}.`);return
 }
 if(a==='dispatch'){completeDispatch(val);return}
 if(a==='delay'){
  const o=client.pedidos.find(p=>p.id===val)
  if(!o?.prevista)return
  engine.configurar(o.sku,{lote:{fecha:plusDays(o.prevista,3)}})
  draft=null;selectedOrder=o.id;show('order');notify('Nueva fecha estimada para todo el lote.');return
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')
 if(!b||b.disabled)return
 const name=b.dataset.action, val=b.dataset.value||''
 const keyboard=e.detail===0
 try{
  action(name,val)
 }catch(error){
  if(error?.codigo==='pago_rechazado'){enableError=true;render()}
  else if(error?.codigo==='oferta_modificada'||error?.codigo==='sin_disponibilidad'){show(basketPay?.oferta?'product':'cart')}
  else if(!error?.codigo)console.error(error)
  notify(errMsg(error))
 }
 if(keyboard&&!modal&&!b.isConnected&&document.activeElement===document.body){
   const next=[...document.querySelectorAll('[data-action]')].find(a=>a.dataset.action===name&&(a.dataset.value||'')===val&&a.offsetWidth>0&&!a.closest('[inert]'))
   next?.focus({preventScroll:true})
 }
})
document.addEventListener('input',e=>{
 const el=e.target
 if(el.id==='search'){search=el.value;document.getElementById('results').innerHTML=results();app.querySelector('.scroller').scrollTop=0}
 if(el.id==='quota'||el.id==='arrival'){
  draft[el.id==='quota'?'qty':'date']=el.value;draft.dirty=true
  if(el.id==='arrival')document.querySelector('#date-label').textContent=el.value?'Llegada el '+date(el.value):'Fecha por definir'
 }
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='arrival'&&draft){
  draft.date=el.value;draft.dirty=true
  document.querySelector('#date-label').textContent=el.value?'Llegada el '+date(el.value):'Fecha por definir'
 }
 if(el.id==='sku'){updateSku(el.value);view='product';save();render({start:true});return}
 if(el.dataset.flag||el.dataset.group){
  if(el.dataset.flag)draft[el.dataset.flag]=el.checked
  else{
    const s=new Set(draft[el.dataset.group])
    if(el.checked)s.add(el.value);else s.delete(el.value)
    draft[el.dataset.group]=[...s]
  }
  draft.dirty=true;side()
  const next=el.id?document.getElementById(el.id):[...panel.querySelectorAll('input[data-group]')].find(x=>x.dataset.group===el.dataset.group&&x.value===el.value)
  next?.focus({preventScroll:true})
 }
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(modal)action('dismiss')
  else if(menuOpen)action('close-demo')
  else if(view!=='home')back()
 }
 if(e.key==='Tab'&&(modal||mobile.matches&&menuOpen)){
  const root=modal?sheets:panel
  const elements=[...root.querySelectorAll('button:not(:disabled),input:not(:disabled),select')].filter(x=>x.offsetWidth)
  if(!elements.length)return
  if(e.shiftKey&&document.activeElement===elements[0]){e.preventDefault();elements.at(-1).focus()}
  else if(!e.shiftKey&&document.activeElement===elements.at(-1)){e.preventDefault();elements[0].focus()}
 }
})
window.addEventListener('hashchange',goHash)
mobile.addEventListener('change',()=>{
 menuOpen=mobile.matches&&['configurar','inventario'].includes(location.hash.slice(1));render()
})
load();statusBar();goHash()

