const test = require('node:test');
const assert = require('node:assert/strict');
const { resumirSaldoVentas } = require('../src/utils/saldo-ventas-cliente');

test('el detalle y el total salen de las mismas filas, con o sin documento', () => {
  const a = { id: '9', saldo: '900.05', documentoNumero: null };
  const b = { id: '10', saldo: '1200.20', documentoNumero: 'R12' };
  const r = resumirSaldoVentas([a,b,{id:'11',saldo:'0.00'},{id:'12',saldo:null}]);
  assert.deepEqual(r,{pendiente:'2100.25',cantidad:2,porConciliar:1,detalle:[a,b]});
});

test('no convierte un saldo desconocido en un cobro', () => {
  assert.deepEqual(resumirSaldoVentas([{ saldo: null }]), {
    pendiente:'0.00',cantidad:0,porConciliar:1,detalle:[]
  });
});
