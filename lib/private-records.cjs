'use strict';
// A fixed account ID is intentional: an email edit or another admin cannot acquire this access.
const OWNER_ID='dafb92df-9547-45a0-9f15-1c7f810eca09';
const definitions={
 personas:{table:'usuarios',fields:'id,nombre,nombre_usuario,email,telefono,tipo,estado,fecha_nacimiento,dni,especialidad,matricula,matricula_organismo,especialidades_detalle,empresa,created_at',columns:['id','nombre','nombre_usuario','email','telefono','tipo','estado','fecha_nacimiento','dni','especialidad','matricula','matricula_organismo','especialidades_detalle','empresa','ubicaciones','created_at']},
 trabajos:{table:'pedidos',fields:'id,usuario_id,profesional_id,servicio,descripcion,estado,estado_pago,precio_cliente,created_at',columns:['id','servicio','descripcion','estado','estado_pago','cliente','usuario_id','profesional','profesional_id','precio_historico_ars','pagado_centavos','comision_acordada_centavos','comision_cobrada_centavos','descuento_centavos','beneficio_profesional_centavos','credito_referidos_centavos','beneficio_codigo_profesional_centavos','reserva_estimada_centavos','costo_procesador_real','custodia_estado','pagado_at','codigo_at','horas_hasta_codigo','liquidado_at','created_at']},
 reclamos:{table:'reclamos',fields:'id,pedido_id,creado_por,contra_id,tipo,categoria,descripcion,estado,created_at,descargo,descargo_at,resolucion,resuelta_at,cliente_bruto,socio_bruto,comision_cliente,comision_socio',columns:['id','pedido_id','servicio','reportante','creado_por','contraparte','contra_id','tipo','categoria','descripcion','estado','importe_trabajo_en_custodia_centavos','descargo','descargo_at','resolucion','resuelta_at','cliente_bruto','socio_bruto','comision_cliente','comision_socio','created_at']}
};
function csvCell(value){
 if(value==null)return '""';
 let text=typeof value==='object'?JSON.stringify(value):String(value);
 // Quoting alone does not stop Excel formula execution. Preserve untrusted text as text.
 if(typeof value!=='number' && /^[\s\u0000-\u001f]*[=+\-@]/u.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function csv(columns,rows){return '\uFEFF'+[columns,...rows.map(r=>columns.map(k=>r[k]))].map(r=>r.map(csvCell).join(';')).join('\r\n');}
const excelLabels={id:'ID',nombre:'Nombre',nombre_usuario:'Usuario',email:'Correo',telefono:'Teléfono',dni:'DNI',tipo:'Tipo',estado:'Estado',fecha_nacimiento:'Fecha de nacimiento',created_at:'Fecha de creación (Argentina)',descripcion:'Descripción',matricula:'Matrícula',matricula_organismo:'Organismo de matrícula',especialidad:'Especialidad',servicio:'Servicio',cliente:'Cliente',profesional:'Profesional',usuario_id:'ID cliente',profesional_id:'ID profesional',pedido_id:'ID pedido',reportante:'Reportante',contraparte:'Contraparte',creado_por:'ID reportante',contra_id:'ID contraparte',cliente_bruto:'Reparto bruto al cliente',socio_bruto:'Reparto bruto al socio',comision_cliente:'Comisión al cliente',comision_socio:'Comisión al socio',horas_hasta_codigo:'Horas desde el pago hasta el código'};
const cents=k=>k.endsWith('_centavos')||['cliente_bruto','socio_bruto','comision_cliente','comision_socio'].includes(k);
const heading=k=>(excelLabels[k]||k.replace(/_centavos$/,'').replaceAll('_',' '))+(cents(k)?' (ARS)':'');
const dateColumn=k=>k==='fecha_nacimiento'||k.endsWith('_at');
function excelDate(key,value){
 if(value==null||value==='')return null;
 if(key==='fecha_nacimiento')return new Date(String(value).slice(0,10)+'T00:00:00Z');
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return String(value);
 // Excel has no timezone: store the Argentine wall clock as a native Excel date.
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return new Date(Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day),Number(p.hour),Number(p.minute),Number(p.second)));
}
async function xlsx(kind,columns,rows){
 const Excel=require('exceljs');const book=new Excel.Workbook();book.creator='ChamBA';
 function sheet(name,keys,data){
  const ws=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1}]});
  ws.columns=keys.map(k=>({header:heading(k),key:k,width:k==='descripcion'?55:Math.max(20,Math.min(38,heading(k).length+2))}));
  for(const source of data){const row={};for(const k of keys){const v=source[k];row[k]=v==null?null:dateColumn(k)?excelDate(k,v):cents(k)?Number(v)/100:typeof v==='object'?JSON.stringify(v):['dni','telefono','cuit'].includes(k)?String(v):v;}ws.addRow(row);}
  ws.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,ws.rowCount),column:keys.length}};
  ws.getRow(1).height=32;ws.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFB84B0B'}};c.alignment={vertical:'middle',wrapText:true};});
  keys.forEach((k,i)=>{if(dateColumn(k))ws.getColumn(i+1).numFmt=k==='fecha_nacimiento'?'dd/mm/yyyy':'dd/mm/yyyy hh:mm';if(cents(k)||k==='precio_historico_ars')ws.getColumn(i+1).numFmt='#,##0.00';});
  return ws;
 }
 const nested=['empresa','ubicaciones','especialidades_detalle'];
 sheet({personas:'Personas',trabajos:'Trabajos',reclamos:'Reclamos'}[kind],columns.filter(k=>!nested.includes(k)),rows);
 if(kind==='personas'){
  sheet('Ubicaciones',['persona_id','etiqueta','direccion','piso_depto','referencias','tipo'],rows.flatMap(r=>(r.ubicaciones||[]).map(x=>({...x,persona_id:r.id}))));
  sheet('Especialidades',['persona_id','especialidad','matricula','organismo'],rows.flatMap(r=>(r.especialidades_detalle||[]).map(x=>({...x,persona_id:r.id}))));
  sheet('Empresas',['persona_id','razon_social','cuit','representante','cargo','domicilio_fiscal','profesionales_matriculados'],rows.filter(r=>r.empresa).map(r=>({...r.empresa,persona_id:r.id})));
 }
 sheet('Información',['detalle'],[{detalle:'Exportación privada de ChamBA. Pagos simulados.'},{detalle:'Importes expresados en pesos argentinos (ARS). Fechas en dd/mm/aaaa y horarios de Argentina (America/Argentina/Buenos_Aires), en formato de 24 horas.'},{detalle:'La reserva del procesador es estimada. No representa un cargo real de Mercado Pago.'},{detalle:'Los documentos se consultan desde la ficha privada; no se incluyen enlaces de acceso en este libro.'}]);
 return Buffer.from(await book.xlsx.writeBuffer());
}
function mount(app,{auth,sb,sbAll,sign,limited}){
 function owner(req,res,next){if(req.usuario.tipo!=='admin'||req.usuario.estado!=='aprobado'||req.usuario.id!==OWNER_ID)return res.status(403).json({error:'Este registro privado está reservado al titular de ChamBA.'});next();}
 app.use('/api/privado',auth,owner,limited(60));
 async function related(table,field,ids,fields){ids=[...new Set(ids.filter(Boolean))];const out=[];for(let i=0;i<ids.length;i+=100)out.push(...await sbAll(`${table}?${field}=in.(${ids.slice(i,i+100).join(',')})&select=${fields}&order=${table==='custodias'?'pedido_id':'id'}.asc`));return out;}
 async function enrich(kind,rows){
  if(!rows.length)return rows;
  if(kind==='personas'){
   const locations=await related('ubicaciones','usuario_id',rows.map(r=>r.id),'id,usuario_id,etiqueta,direccion,piso_depto,referencias,tipo');
   return rows.map(r=>({...r,tipo:r.empresa?'empresa':r.tipo,ubicaciones:locations.filter(l=>l.usuario_id===r.id).map(({id,usuario_id,...l})=>l)}));
  }
  const ids=rows.flatMap(r=>kind==='trabajos'?[r.usuario_id,r.profesional_id]:[r.creado_por,r.contra_id]);
  const people=new Map((await related('usuarios','id',ids,'id,nombre')).map(u=>[u.id,u.nombre]));
  const jobIds=rows.map(r=>kind==='trabajos'?r.id:r.pedido_id);
  const custody=new Map((await related('custodias','pedido_id',jobIds,'pedido_id,total,comision,estado,pagado_at,codigo_at,liquidado_at,configuracion')).map(c=>[c.pedido_id,c]));
  if(kind==='reclamos'){
   const jobs=new Map((await related('pedidos','id',jobIds,'id,servicio')).map(p=>[p.id,p]));
   return rows.map(r=>({...r,reportante:people.get(r.creado_por)||'',contraparte:people.get(r.contra_id)||'',servicio:jobs.get(r.pedido_id)?.servicio||'',importe_trabajo_en_custodia_centavos:custody.get(r.pedido_id)?.total??null}));
  }
  const ledger=await related('libro_contable','pedido_id',jobIds,'id,pedido_id,origen,destino,centavos');
  return rows.map(({precio_cliente,...r})=>{const c=custody.get(r.id),p=c?.configuracion?.promocion;return {...r,cliente:people.get(r.usuario_id)||'',profesional:people.get(r.profesional_id)||'',precio_historico_ars:precio_cliente,pagado_centavos:c?.total??null,comision_acordada_centavos:c?.comision??null,comision_cobrada_centavos:c?ledger.filter(l=>l.pedido_id===r.id).reduce((s,l)=>s+(l.destino==='comisiones'?Number(l.centavos):0)-(l.origen==='comisiones'?Number(l.centavos):0),0):null,descuento_centavos:p?.descuento_centavos??null,beneficio_profesional_centavos:p?.beneficio_profesional_centavos??null,credito_referidos_centavos:p?.credito_referidos_centavos??null,beneficio_codigo_profesional_centavos:p?.beneficio_codigo_profesional_centavos??null,reserva_estimada_centavos:p?.reserva_centavos??null,costo_procesador_real:'No aplica: pagos simulados',custodia_estado:c?.estado??null,pagado_at:c?.pagado_at??null,codigo_at:c?.codigo_at??null,horas_hasta_codigo:c?.codigo_at?Math.round((Date.parse(c.codigo_at)-Date.parse(c.pagado_at))/36000)/100:null,liquidado_at:c?.liquidado_at??null};});
 }
 app.get('/api/privado/:kind',async(req,res)=>{
  const d=Object.hasOwn(definitions,req.params.kind)?definitions[req.params.kind]:null;if(!d)return res.status(404).json({error:'Registro inexistente.'});
  const exporting=['csv','xlsx'].includes(req.query.formato);
  const page=Number(req.query.pagina||1);if(!Number.isInteger(page)||page<1||page>20000)return res.status(400).json({error:'Página inválida.'});
  let filter='';for(const [key,op] of [['desde','gte'],['hasta','lt']])if(req.query[key]){if(!/^\d{4}-\d{2}-\d{2}$/.test(req.query[key])||!Number.isFinite(Date.parse(req.query[key])))return res.status(400).json({error:'Fecha inválida.'});filter+=`&created_at=${op}.${req.query[key]}T00:00:00-03:00`;}
  const path=`${d.table}?select=${d.fields}&order=created_at.desc,id.asc${filter}`;
  let rows=[];
  if(exporting){for(let offset=0;offset<=10000;offset+=500){const part=await sb(path+`&limit=500&offset=${offset}`);rows.push(...part);if(rows.length>10000)return res.status(413).json({error:'La exportación supera 10.000 registros. Acotá las fechas.'});if(part.length<500)break;}}
  else rows=await sb(path+`&limit=51&offset=${(page-1)*50}`);
  const more=!exporting&&rows.length>50;rows=await enrich(req.params.kind,exporting?rows:rows.slice(0,50));
  await sb('auditoria','POST',{actor_id:req.usuario.id,accion:exporting?'registro_privado_exportado':'registro_privado_consultado',datos:{registro:req.params.kind,cantidad:rows.length,pagina:page,desde:req.query.desde||null,hasta:req.query.hasta||null}});
  if(req.query.formato==='xlsx'){const buffer=await xlsx(req.params.kind,d.columns,rows);res.set('Content-Disposition',`attachment; filename="chamba-${req.params.kind}.xlsx"`);return res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);}
  if(exporting){res.set('Content-Disposition',`attachment; filename="chamba-${req.params.kind}.csv"`);return res.type('text/csv; charset=utf-8').send(csv(d.columns,rows));}
  res.json({columns:d.columns,rows,more,page,simulado:true});
 });
 app.get('/api/privado/personas/:id/documentos',async(req,res)=>{
  const [u]=await sb(`usuarios?id=eq.${req.params.id}&select=dni_foto_path,foto_perfil_path,documento_fiscal_path`);if(!u)return res.status(404).json({error:'Persona inexistente.'});
  await sb('auditoria','POST',{actor_id:req.usuario.id,accion:'registro_privado_documentos',datos:{usuario_id:req.params.id}});
  const documentos=[];for(const [key,nombre] of [['dni_foto_path','DNI'],['foto_perfil_path','Foto de perfil'],['documento_fiscal_path','Constancia ARCA']])if(u[key]){const url=await sign('identificaciones',u[key],600);if(!url)throw Object.assign(Error('No se pudo abrir el documento. Intentá nuevamente.'),{status:503});documentos.push({nombre,url});}
  res.json({documentos,vence_en_segundos:600});
 });
}
module.exports={mount,csv,xlsx,OWNER_ID};
