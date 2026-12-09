function monto(x){
 if(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(String(x??'')))return null;
 const [base,f='']=String(x).split('.');return BigInt(base)*100n+BigInt(f.padEnd(2,'0'));
}
module.exports={monto};
