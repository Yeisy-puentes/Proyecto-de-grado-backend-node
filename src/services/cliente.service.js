const { createHash } = require('node:crypto');
const {operarUnaVez}=require('../utils/operaciones-offline');
const {assert}=require('../utils/ventas');
const repo = require('../repositories/cliente.repository');

function notFoundError() {
  const err = new Error('Cliente no encontrado');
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

async function search(texto) {
  if (!texto || texto.trim().length < 2) return [];
  return repo.findByCedulaOTelefono(texto.trim());
}

/**
 * Correo y dirección son opcionales: si llegan vacíos se guardan como NULL
 * (un correo vacío '' chocaría con el índice único de correo).
 */
function normalizarOpcionales(data) {
  const limpio = { ...data };
  for (const campo of ['correo', 'direccion']) {
    if (campo in limpio) {
      const valor = typeof limpio[campo] === 'string' ? limpio[campo].trim() : limpio[campo];
      limpio[campo] = valor || null;
    }
  }
  return limpio;
}

function datosCliente(data) {
  const raw=data??{};
  const campos={nombre_completo:150,cedula:20,telefono:20,correo:100,direccion:200};
  const limpio={};
  for(const [campo,limite] of Object.entries(campos)){
    const value=raw[campo],opcional=campo==='correo'||campo==='direccion';
    if(opcional&&(value==null||value==='')){limpio[campo]=null;continue;}
    if(typeof value!=='string'||(!opcional&&!value.trim())||value.trim().length>limite)throw badRequest('Revisa el campo '+campo+'.');
    limpio[campo]=value.trim()||null;
  }
  return limpio;
}

async function create(data,usuario){
  const raw=data??{},limpio=datosCliente(raw);
  try {
    if(raw.operacion==null)return await repo.create(limpio);
    if(!usuario||typeof raw.operacion!=='string'||!/^[0-9a-f]{32}$/.test(raw.operacion))throw badRequest('Identificador de operación inválido.');
    const huella=createHash('sha256').update(JSON.stringify(limpio)).digest('hex');
    return await repo.crearUnaVez(limpio,{usuario,operacion:raw.operacion,huella});
  } catch(error) {
    if(error.code==='ER_DUP_ENTRY')throw Object.assign(new Error('Ya existe un cliente con esa cédula o correo. Busca su ficha antes de repetir.'),{status:409});
    throw error;
  }
}

async function update(id, data) {
  const actual = await getById(id);
  return repo.update(id, { ...actual, ...normalizarOpcionales(data) });
}

async function editarUnaVez(c,usuario,id,data){
  assert(typeof id==='string'&&/^[1-9]\d{0,9}$/.test(id),400,'Cliente inválido.');
  const nuevo=datosCliente(data),base=datosCliente(data.base);
  return operarUnaVez(c,usuario,data.operacion,'cliente:editar',[id,nuevo,base],async()=>{
    const [[actual]]=await c.execute('SELECT nombre_completo,cedula,telefono,correo,direccion FROM clientes WHERE id_cliente=? FOR UPDATE',[id]);
    assert(actual,404,'Cliente no encontrado.');
    assert(Object.keys(base).every(k=>(actual[k]??null)===base[k]),409,'El cliente cambió en otro equipo. Revisa su ficha antes de actualizar.');
    return repo.update(id,nuevo,c);
  });
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, search, create, update, editarUnaVez, remove };
