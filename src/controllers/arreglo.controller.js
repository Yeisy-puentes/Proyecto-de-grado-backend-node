const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/arreglo.service');

const getAll = asyncHandler(async (req, res) => {
  const { id_estado, id_cliente, fecha_entrega, q } = req.query;
  const user = req.usuario;
  const full = user.nombre_rol === 'Administrador' || user.permisos.some(p => ['arreglos:ver', 'clientes:ver'].includes(p));
  const rows = await service.getAll(full ? { id_estado, id_cliente, fecha_entrega, q } : { fecha_entrega });
  if (full) return res.json(rows);
  const agenda = user.permisos.includes('agenda:ver');
  return res.json(rows.map(r => ({
    id_arreglo: r.id_arreglo, id_cliente: r.id_cliente, nombre_completo: r.nombre_completo,
    telefono: r.telefono, descripcion: r.descripcion, id_estado: r.id_estado, nombre_estado: r.nombre_estado,
    fecha_ingreso: r.fecha_ingreso, hora_ingreso: r.hora_ingreso, fecha_entrega: r.fecha_entrega,
    hora_entrega: r.hora_entrega, ...(agenda && { valor: r.valor, pagado: r.pagado, saldo_pendiente: r.saldo_pendiente }),
  })));
});

const getById = asyncHandler(async (req, res) => {
  res.json(await service.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  // El usuario que registra el arreglo sale del token (req.usuario.sub), no del body.
  const item = await service.create({ ...req.body, id_usuario: req.usuario?.sub ?? null });
  res.status(201).json(item);
});

const update = asyncHandler(async (req, res) => {
  res.json(await service.update(req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).send();
});

const notificar = asyncHandler(async (req, res) => {
  res.json(await service.notificarListo(req.params.id));
});

module.exports = { getAll, getById, create, update, remove, notificar };
