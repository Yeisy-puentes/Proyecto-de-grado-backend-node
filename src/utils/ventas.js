const id=x=>typeof x==='string'&&/^[1-9]\d{0,14}$/.test(x);
const texto=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const talla=x=>texto(x,40)?x.trim().toLocaleUpperCase('es-CO'):null;
const money=x=>typeof x==='string'&&/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(x)?BigInt(x.split('.')[0])*100n+BigInt((x.split('.')[1]??'').padEnd(2,'0')):null;
const decimal=n=>n/100n+'.'+String(n%100n).padStart(2,'0');
const fecha=x=>typeof x==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const hoy=()=>new Date(Date.now()-18000000).toISOString().slice(0,10);
const fallo=(status,msg)=>Object.assign(new Error(msg),{status});
const assert=(ok,status,msg)=>{if(!ok)throw fallo(status,msg)};
async function trans(pool,res,next,fn,{lecturaConfirmada=false}={}){
 let c;try{c=await pool.getConnection();if(lecturaConfirmada)await c.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');await c.beginTransaction();const [status,body]=await fn(c);await c.commit();res.status(status).json(body);}
 catch(e){if(c)await c.rollback();if(e.status)res.status(e.status).json({error:e.message});else if(e.code==='ER_DUP_ENTRY')res.status(409).json({error:'Ya existe esa referencia o número de documento'});else next(e);}
 finally{if(c)c.release();}
}
module.exports={id,texto,talla,money,decimal,fecha,hoy,assert,trans};
