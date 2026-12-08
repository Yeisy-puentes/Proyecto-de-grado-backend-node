const pool = require('../config/db');
const {monto: montoExacto} = require('../utils/montos');
const repo = require('../repositories/pagos.repository');
const arregloRepo = require('../repositories/arreglo.repository');
const formatMoney = require('../utils/formatMoney');

function notFoundError() {
  const err = new Error('Pago no encontrado');
  err.status = 404;
  return err;
}

function badRequest(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

async function getAll() {
  return repo.findAll();
}

async function getById(id) {
  const item = await repo.findById(id);
  if (!item) throw notFoundError();
  return item;
}

async function getByArreglo(idArreglo) {
  return repo.findByArreglo(idArreglo);
}

async function validarSaldoDisponible(idArreglo, monto, { excluirPagoId } = {}) {
  const arreglo = await arregloRepo.findById(idArreglo);
  if (arreglo?.nombre_estado === 'Dado de baja') throw Object.assign(new Error('El arreglo ya está dado de baja.'), {status:409});
  if (!arreglo) throw badRequest('id_arreglo inválido');
  if(arreglo.saldo_pendiente===null)throw Object.assign(new Error('El saldo requiere conciliación.'),{status:409});

  let totalPagado = await repo.sumPagosByArreglo(idArreglo);
  if (excluirPagoId) {
    const pagoActual = await repo.findById(excluirPagoId);
    if (pagoActual && Number(pagoActual.id_arreglo) === Number(idArreglo)) totalPagado -= Number(pagoActual.monto);
  }

  const saldoDisponible = Number(arreglo.valor) - totalPagado;
  if (monto > saldoDisponible + 0.001) {
    throw badRequest(
      `El monto (${formatMoney(monto)}) supera el saldo pendiente del arreglo (${formatMoney(saldoDisponible)})`
    );
  }
}

async function create(data) {
  const monto = montoExacto(data.monto);
  const {fecha_pago, id_tipo_pago, id_arreglo, operacion} = data;
  if (monto === null || monto <= 0n || !/^-?[1-9]\d{0,9}$/.test(String(id_arreglo))
      || !/^[1-9]\d{0,9}$/.test(String(id_tipo_pago)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(fecha_pago))
      || (operacion != null && !/^[0-9a-f]{32}$/.test(operacion))) throw badRequest('Revisa el monto, la fecha y el método.');
  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    const [[arreglo]] = await conn.execute(`SELECT a.valor,a.saldo_verificable,e.nombre_estado,
      IF(LOWER(a.estado_anterior)='archivado' AND e.nombre_estado='Entregado',1,0) archivado
      FROM arreglos a JOIN estados e USING(id_estado) WHERE a.id_arreglo=? FOR UPDATE`,[id_arreglo]);
    if (!arreglo) throw badRequest('id_arreglo inválido');
    const [[previo]] = operacion ? (await conn.execute('SELECT id_pago,monto,id_tipo_pago FROM pagos WHERE id_arreglo=? AND operacion=?',[id_arreglo,operacion])) : [[]];
    if (previo) {
      if (montoExacto(previo.monto)!==monto || Number(previo.id_tipo_pago)!==Number(id_tipo_pago)) throw badRequest('La operación ya se usó con otro monto o método.');
      id = previo.id_pago;
    } else {
      const [[total]] = await conn.execute('SELECT COALESCE(SUM(monto),0) monto FROM pagos WHERE id_arreglo=?',[id_arreglo]);
      const valor=montoExacto(arreglo.valor), pagado=montoExacto(total.monto);
      if (!arreglo.saldo_verificable || valor===null || pagado===null) throw badRequest('El saldo requiere conciliación.');
      if (arreglo.nombre_estado === 'Pendiente') throw badRequest('Pasa el arreglo a En Taller antes de registrar un pago.');
      if (arreglo.archivado || !['En Proceso','En Taller','Listo','Entregado'].includes(arreglo.nombre_estado) || monto>valor-pagado) throw badRequest('El arreglo no admite ese pago o el monto supera el saldo.');
      const [[metodo]]=await conn.execute('SELECT id_tipo_pago FROM tipo_pago WHERE id_tipo_pago=?',[id_tipo_pago]);
      if (!metodo) throw badRequest('Selecciona un método de pago válido.');
      const [nuevo]=await conn.execute('INSERT INTO pagos(monto,fecha_pago,id_tipo_pago,id_arreglo,operacion) VALUES(?,?,?,?,?)',[data.monto,fecha_pago,id_tipo_pago,id_arreglo,operacion??null]);
      id = nuevo.insertId;
      if (arreglo.nombre_estado !== 'Entregado' && monto === valor - pagado) {
        const [entregado] = await conn.execute(`UPDATE arreglos a
          JOIN estados e ON e.nombre_estado='Entregado'
          SET a.id_estado=e.id_estado, a.fecha_real_entrega=DATE(UTC_TIMESTAMP() - INTERVAL 5 HOUR),
              a.hora_real_entrega=TIME(UTC_TIMESTAMP() - INTERVAL 5 HOUR)
          WHERE a.id_arreglo=?`, [id_arreglo]);
        if (entregado.affectedRows !== 1) throw new Error('No se pudo registrar la entrega del arreglo.');
      }
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();throw error;
  } finally { conn.release(); }
  return repo.findById(id);
}

async function update(id, data) {
  const actual = await getById(id);
  const anterior=await arregloRepo.findById(actual.id_arreglo);
  if(anterior?.nombre_estado === 'Dado de baja') throw Object.assign(new Error('El arreglo ya está dado de baja.'),{status:409});
  const idArreglo = data.id_arreglo ?? actual.id_arreglo;
  const monto = data.monto !== undefined ? Number(data.monto) : Number(actual.monto);

  if (montoExacto(monto) === null || monto <= 0) throw badRequest('monto debe ser mayor a 0');
  if (Number(idArreglo) !== Number(actual.id_arreglo)) throw badRequest('El pago pertenece a otro arreglo.');
  await validarSaldoDisponible(idArreglo, monto, { excluirPagoId: id });

  return repo.update(id, {
    monto,
    fecha_pago: data.fecha_pago ?? actual.fecha_pago,
    id_tipo_pago: data.id_tipo_pago ?? actual.id_tipo_pago,
    id_arreglo: idArreglo,
  });
}

async function remove(id) {
  const pago=await getById(id);
  const anterior=await arregloRepo.findById(pago.id_arreglo);
  if(anterior?.nombre_estado === 'Dado de baja') throw Object.assign(new Error('El arreglo ya está dado de baja.'),{status:409});
  return repo.remove(id);
}

module.exports = { getAll, getById, getByArreglo, create, update, remove };
