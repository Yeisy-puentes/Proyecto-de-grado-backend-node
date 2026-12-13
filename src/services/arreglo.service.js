const {createHash} = require('node:crypto');
const pool = require('../config/db');
const {assert}=require('../utils/ventas');
const {clave,operarUnaVez}=require('../utils/operaciones-offline');
const repo = require('../repositories/arreglo.repository');
const pagosRepo = require('../repositories/pagos.repository');
const tipoPagoRepo = require('../repositories/tipoPago.repository');
const estadoRepo = require('../repositories/estado.repository');
const emailService = require('../services/email.service');
const { normalizarHora } = require('../utils/hora');

const relojRecepcion = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function recepcionActual(instante = new Date()) {
  const { year,month,day,hour,minute,second } = Object.fromEntries(relojRecepcion.formatToParts(instante).map(p => [p.type,p.value]));
  return {fecha_ingreso: year+'-'+month+'-'+day, hora_ingreso: hour+':'+minute+':'+second};
}

const ESTADO_INICIAL = 'Pendiente';
const ESTADO_LISTO = 'Listo';

function notFoundError() {
  const err = new Error('Arreglo no encontrado');
  err.status = 404;
  return err;
}

function badRequest(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

async function getAll(filtros) {
  return repo.findAll(filtros);
}

async function getById(id) {
  const item = await repo.findById(id);
  if (!item) throw notFoundError();
  return item;
}

async function resolverIdEstado(id_estado) {
  if (!id_estado) {
    const inicial = await estadoRepo.findByNombre(ESTADO_INICIAL);
    if (!inicial) throw badRequest(`No existe el estado inicial "${ESTADO_INICIAL}" en la tabla estado`);
    return inicial.id_estado;
  }
  const estado = await estadoRepo.findById(id_estado);
  if (!estado) throw badRequest('id_estado inválido');
  if (estado.nombre_estado === 'Dado de baja') throw badRequest('Usa la opción Dar de baja.');
  return estado.id_estado;
}

async function notificarSiListo(arregloActualizado, idEstadoAnterior) {
  const estadoListo = await estadoRepo.findByNombre(ESTADO_LISTO);
  const paseAListo = estadoListo
    && arregloActualizado.id_estado === estadoListo.id_estado
    && idEstadoAnterior !== estadoListo.id_estado;

  if (!paseAListo) return null;

  return emailService.enviarArregloListo({
    cliente: {
      nombre_completo: arregloActualizado.nombre_completo,
      correo: arregloActualizado.correo,
    },
    arreglo: arregloActualizado,
    saldoPendiente: Number(arregloActualizado.saldo_pendiente),
  });
}

/** 'YYYY-MM-DD' de un DATE que puede venir como string o como Date (mysql2). */
function claveFecha(fecha) {
  if (!fecha) return null;
  if (fecha instanceof Date) {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }
  return String(fecha).slice(0, 10);
}

/** Si la entrega es el mismo día del ingreso, la hora de entrega no puede ser anterior. */
function validarHoras({ fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega }) {
  const mismoDia = fecha_entrega && claveFecha(fecha_ingreso) === claveFecha(fecha_entrega);
  if (mismoDia && hora_ingreso && hora_entrega && hora_entrega < hora_ingreso) {
    throw badRequest('La hora de entrega no puede ser anterior a la hora de ingreso el mismo día');
  }
}

function validarFechaEntrega(fecha) {
  const match = typeof fecha === 'string' && /^([1-9]\d{3})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!match || new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toISOString().slice(0, 10) !== fecha) {
    throw badRequest('Ingresa una fecha de entrega válida.');
  }
  return fecha;
}

async function create(data) {
  if(data.cliente_operacion!=null){
    if(!data.id_usuario||typeof data.cliente_operacion!=='string'||!/^[0-9a-f]{32}$/.test(data.cliente_operacion))
      throw badRequest('Referencia local del cliente inválida.');
    const [[r]]=await pool.execute('SELECT cliente FROM operaciones_creacion_cliente WHERE usuario=? AND operacion=?',[data.id_usuario,data.cliente_operacion]);
    if(!r?.cliente)throw Object.assign(new Error('Primero confirma el registro del cliente.'),{status:409});
    data={...data,id_cliente:r.cliente};
  }
  const requeridos = ['valor', 'id_cliente'];
  const faltante = requeridos.find((campo) => !data[campo] && data[campo] !== 0);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  if (Number(data.valor) < 0) throw badRequest('valor debe ser mayor o igual a 0');

  const operacion = data.operacion ?? null;
  const registrado = data.registrado_local ?? null;
  if(data.reserva_numero!==undefined&&!operacion)throw badRequest('Falta la operación de la reserva.');
  if ((operacion !== null && (!data.id_usuario || typeof operacion !== 'string' || !/^[0-9a-f]{32}$/.test(operacion))) ||
      (registrado !== null && (!operacion || typeof registrado !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(registrado) || !Number.isFinite(Date.parse(registrado))))) {
    throw badRequest('Identificador o fecha del registro local inválido.');
  }
  const huella = operacion && createHash('sha256').update(JSON.stringify([
    data.descripcion ?? null, data.fecha_entrega, data.hora_entrega, data.valor, data.id_cliente, data.id_estado ?? null,
    data.abono_inicial?.monto ?? null, data.abono_inicial?.id_tipo_pago ?? null, registrado,
    ...(data.reserva_numero!==undefined?[data.reserva_numero]:[]),
  ])).digest('hex');
  const fecha_entrega = validarFechaEntrega(data.fecha_entrega);
  if (registrado && Date.parse(registrado)>Date.now()+120000) throw badRequest('Revisa la fecha y hora del equipo.');
  const {fecha_ingreso, hora_ingreso} = recepcionActual(registrado ? new Date(registrado) : undefined);
  const hora_entrega = normalizarHora(data.hora_entrega, 'hora_entrega');
  if (!hora_entrega) throw badRequest('Ingresa la hora estimada de entrega.');
  if (fecha_entrega < fecha_ingreso) {
    throw badRequest('La fecha de entrega no puede ser anterior a la fecha de ingreso.');
  }
  validarHoras({ fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega });
  const id_estado = await resolverIdEstado(data.id_estado);

  const abono = await validarAbonoInicial(data.abono_inicial, Number(data.valor), fecha_ingreso);

  // El arreglo y su abono se guardan juntos: si falla el abono, no queda el arreglo a medias.
  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    if (operacion) {
      await conn.execute('INSERT INTO operaciones_creacion_arreglo(usuario,operacion,huella) VALUES(?,?,?) ON DUPLICATE KEY UPDATE operacion=operacion', [data.id_usuario,operacion,huella]);
      const [[op]] = await conn.execute('SELECT huella,arreglo FROM operaciones_creacion_arreglo WHERE usuario=? AND operacion=? FOR UPDATE', [data.id_usuario,operacion]);
      if (op.huella !== huella) throw Object.assign(new Error('El registro local ya se usó con datos diferentes.'),{status:409});
      if (op.arreglo !== null) {
        await conn.commit();
        const previo = await repo.findById(op.arreglo);
        if (!previo) throw Object.assign(new Error('El arreglo ya fue registrado y luego eliminado. No se volverá a crear.'),{status:409});
        return previo;
      }
    }
    id = await repo.insert({
      descripcion: data.descripcion ?? null,
      fecha_ingreso,
      hora_ingreso,
      fecha_entrega,
      hora_entrega,
      valor: data.valor,
      id_cliente: data.id_cliente,
      id_estado,
      id_usuario: data.id_usuario ?? null,
      reserva_numero: data.reserva_numero,
    }, conn);
    if (abono) await pagosRepo.insert({ ...abono, id_arreglo: id }, conn);
    if (operacion) await conn.execute('UPDATE operaciones_creacion_arreglo SET arreglo=? WHERE usuario=? AND operacion=?',[id,data.id_usuario,operacion]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return repo.findById(id);
}

/** Abono opcional al crear el arreglo: { monto, id_tipo_pago }. Devuelve null si no hay abono. */
async function validarAbonoInicial(abono, valor, fechaIngreso) {
  if (!abono || !Number(abono.monto)) return null;

  const monto = Number(abono.monto);
  if (monto < 0) throw badRequest('El abono debe ser mayor a 0');
  if (monto > valor) throw badRequest('El abono no puede ser mayor al valor del arreglo');
  if (!abono.id_tipo_pago) throw badRequest('Selecciona el método de pago del abono');

  const tipoPago = await tipoPagoRepo.findById(abono.id_tipo_pago);
  if (!tipoPago) throw badRequest('id_tipo_pago inválido');

  return {
    monto,
    id_tipo_pago: tipoPago.id_tipo_pago,
    fecha_pago: fechaIngreso,
  };
}

async function update(id, data) {
  const actual = await getById(id);
  if (actual.nombre_estado === 'Dado de baja') throw badRequest('El arreglo ya está dado de baja.');
  const id_estado = data.id_estado ? await resolverIdEstado(data.id_estado) : actual.id_estado;

  // Clientes anteriores pueden seguir enviando el valor sin cambios.
  if (data.valor != null && (actual.valor == null || Number(data.valor) !== Number(actual.valor))) {
    throw badRequest('Para cambiar el valor usa la acción Editar precio.');
  }

  const {fecha_ingreso, hora_ingreso} = actual;
  const hora_entrega = data.hora_entrega !== undefined
    ? normalizarHora(data.hora_entrega, 'hora_entrega')
    : actual.hora_entrega;
  const fecha_entrega = data.fecha_entrega ?? actual.fecha_entrega;
  if (claveFecha(fecha_entrega) !== claveFecha(actual.fecha_entrega) || hora_entrega !== actual.hora_entrega) {
    if (fecha_entrega && fecha_ingreso && claveFecha(fecha_entrega) < claveFecha(fecha_ingreso)) {
      throw badRequest('La fecha de entrega no puede ser anterior a la fecha de ingreso.');
    }
    validarHoras({ fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega });
  }

  const actualizado = await repo.update(id, {
    descripcion: data.descripcion ?? actual.descripcion,
    fecha_ingreso,
    hora_ingreso,
    fecha_entrega,
    hora_entrega,
    id_cliente: data.id_cliente ?? actual.id_cliente,
    id_estado,
    nombre_estado: (await estadoRepo.findById(id_estado))?.nombre_estado,
    // Quien registró el arreglo no cambia al editarlo.
    id_usuario: actual.id_usuario,
  });

  const resultadoCorreo = await notificarSiListo(actualizado, actual.id_estado);
  return { ...actualizado, notificacion_correo: resultadoCorreo };
}

/** Registra únicamente avances de taller. El recibo y el cambio se confirman juntos. */
async function avanzarEstado(ref,data,usuario){
  const {operacion,desde,hacia}=data??{};
  const local=typeof ref==='string'&&/^local-[0-9a-f]{32}$/.test(ref);
  assert((local||typeof ref==='string'&&/^[1-9]\d{0,9}$/.test(ref))&&clave(operacion),400,'Referencia de arreglo inválida.');
  const estados={pendiente:'Pendiente',en_proceso:'En Proceso',listo:'Listo'};
  assert(desde==='pendiente'&&['en_proceso','listo'].includes(hacia)||desde==='en_proceso'&&hacia==='listo',400,'Este cambio de estado no está permitido.');
  const conn=await pool.getConnection();
  let id,notificar=false,anterior;
  try{
    await conn.beginTransaction();
    const recibido=await operarUnaVez(conn,usuario,operacion,'arreglo:avanzar',[ref,desde,hacia],async()=>{
      if(local){
        const [[creacion]]=await conn.execute('SELECT arreglo FROM operaciones_creacion_arreglo WHERE usuario=? AND operacion=?',[usuario,ref.slice(6)]);
        assert(creacion?.arreglo,409,'El arreglo aún no está confirmado.');
        id=creacion.arreglo;
      }else id=Number(ref);
      const [[actual]]=await conn.execute(`SELECT a.id_estado,e.nombre_estado,a.fecha_real_entrega
        FROM arreglos a JOIN estados e ON e.id_estado=a.id_estado WHERE a.id_arreglo=? FOR UPDATE`,[id]);
      assert(actual,404,'Arreglo no encontrado.');
      assert(!actual.fecha_real_entrega&&actual.nombre_estado===estados[desde],409,'El estado cambió en otro equipo. Revisa el arreglo antes de continuar.');
      const [[destino]]=await conn.execute('SELECT id_estado FROM estados WHERE nombre_estado=?',[estados[hacia]]);
      assert(destino,500,'No se encontró el estado de destino.');
      await conn.execute('UPDATE arreglos SET id_estado=? WHERE id_arreglo=?',[destino.id_estado,id]);
      anterior=actual.id_estado;
      notificar=hacia==='listo';
      return {id};
    });
    id=recibido.id;
    await conn.commit();
  }catch(e){await conn.rollback();throw e;}
  finally{conn.release();}
  const arreglo=await getById(id);
  let correo=null;
  if(notificar&&process.env.INTERFAJAS_OFFLINE_FIXTURE!=='1'){
    try{correo=await notificarSiListo(arreglo,anterior);}
    catch{correo={enviado:false,motivo:'No se pudo confirmar el aviso por correo.'};}
  }
  return {...arreglo,notificacion_correo:correo};
}

async function notificarListo(id) {
  const arreglo = await getById(id);
  if (arreglo.nombre_estado === 'Dado de baja') throw badRequest('El arreglo ya está dado de baja.');
  return emailService.enviarArregloListo({
    cliente: { nombre_completo: arreglo.nombre_completo, correo: arreglo.correo },
    arreglo,
    saldoPendiente: Number(arreglo.saldo_pendiente),
  });
}

async function remove(id) {
  if ((await getById(id)).nombre_estado === 'Dado de baja') throw badRequest('Un arreglo dado de baja conserva su historial.');
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, create, update, remove, notificarListo, avanzarEstado };
