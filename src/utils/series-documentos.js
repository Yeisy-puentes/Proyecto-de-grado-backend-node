const {assert}=require('./ventas');
const tipoValido=tipo=>tipo==='factura'||tipo==='remision';
const folio=(prefijo,n,digitos)=>prefijo+String(n).padStart(digitos,'0');
async function bloquearTipo(c,tipo){
 const [[serie]]=await c.execute('SELECT CAST(ultimo AS CHAR) ultimo,prefijo_predeterminado prefijo FROM consecutivos_venta WHERE tipo=? FOR UPDATE',[tipo]);
 assert(serie?.prefijo,503,'El consecutivo de ventas no está disponible');
 return serie;
}
async function asignarNumero(c,tipo,dia){
 const base=await bloquearTipo(c,tipo);
 const [[serie]]=await c.execute(`SELECT id_serie,prefijo,resolucion,digitos,CAST(siguiente AS CHAR) siguiente,CAST(final AS CHAR) final
  FROM series_documento WHERE tipo=? AND desde<=? AND (hasta IS NULL OR hasta>=?) ORDER BY desde DESC LIMIT 1`,[tipo,dia,dia]);
 if(serie){
  const actual=BigInt(serie.siguiente);
  assert(actual<=BigInt(serie.final),409,'El rango de numeración se agotó. Pide a un administrador que configure otro período.');
  const numero=folio(serie.prefijo,actual,serie.digitos);
  const [[usado]]=await c.execute('SELECT id_documento FROM venta_documentos WHERE tipo=? AND numero=?',[tipo,numero]);
  assert(!usado,409,'El siguiente número ya está en uso. Pide a un administrador que revise esta serie.');
  await c.execute('UPDATE series_documento SET siguiente=? WHERE id_serie=?',[String(actual+1n),serie.id_serie]);
  return {numero,serie:serie.id_serie,resolucion:serie.resolucion};
 }
 const [[programada]]=await c.execute('SELECT id_serie FROM series_documento WHERE tipo=? AND desde<=? LIMIT 1',[tipo,dia]);
 assert(!programada,409,'No hay un período de numeración vigente para esta fecha. Pide a un administrador que lo configure.');
 let ultimo=BigInt(base.ultimo), numero, usado;
 do {
  numero=folio(base.prefijo,++ultimo,6);
  const [[reservado]]=await c.execute('SELECT id_serie FROM series_documento WHERE tipo=? AND prefijo=? AND ? BETWEEN inicial AND final LIMIT 1',[tipo,base.prefijo,String(ultimo)]);
  assert(!reservado,409,'Este consecutivo está reservado para otro período. Revisa la fecha del documento.');

  [[usado]]=await c.execute('SELECT id_documento FROM venta_documentos WHERE tipo=? AND numero=?',[tipo,numero]);
 }while(usado);
 await c.execute('UPDATE consecutivos_venta SET ultimo=? WHERE tipo=?',[String(ultimo),tipo]);
 return {numero,serie:null,resolucion:null};
}
module.exports={tipoValido,folio,bloquearTipo,asignarNumero};
