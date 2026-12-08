const assert=require('node:assert/strict');
const test=require('node:test');
const path=require.resolve('../src/config/db');
const llamadas=[];
const db={
  query:async(sql)=>llamadas.push(sql), beginTransaction:async()=>llamadas.push('inicio'),
  execute:async(sql,params)=>{
    llamadas.push({sql,params});
    return sql.startsWith('SELECT COUNT') ? [[{cantidad:25,total:'12345.00'}]] : [[{id:'77',saldo:'100.00'}]];
  },
  commit:async()=>llamadas.push('confirmar'),rollback:async()=>{},release:()=>llamadas.push('liberar'),
};
require.cache[path]={id:path,filename:path,loaded:true,exports:{getConnection:async()=>db}};
const {consultar,filtro}=require('../src/repositories/por-cobrar.repository');
test('usa los mismos filtros para el total y la página, sin interpretar comodines ingresados',async()=>{
  const params={tipo:'pedido',vista:'revisar',q:'A_%=',pagina:99};
  assert.deepEqual(filtro(params).params,['pedido',1,'%A=_=%==%','%A=_=%==%','A_%=']);
  const r=await consultar(params);
  assert.equal(r.resumen.cantidad,25);
  assert.equal(r.pagina,2);
  assert.deepEqual(llamadas[2].params,filtro(params).params);
  assert.deepEqual(llamadas[3].params,[...filtro(params).params,20,20]);
  assert.equal(llamadas.at(-1),'liberar');
});
