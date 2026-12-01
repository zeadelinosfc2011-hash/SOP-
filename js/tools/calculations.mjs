const groups={
length:{mm:.001,cm:.01,m:1,km:1000,in:.0254,ft:.3048},
area:{mm2:1e-6,cm2:1e-4,m2:1,km2:1e6,ha:1e4},
volume:{mL:1e-6,L:.001,m3:1,cm3:1e-6},
mass:{mg:1e-6,g:.001,kg:1,t:1000,lb:.45359237},
speed:{'m/s':1,'km/h':1/3.6,'mi/h':.44704},
acceleration:{'m/s2':1,'ft/s2':.3048},
force:{N:1,kN:1000,kgf:9.80665,lbf:4.448221615},
pressure:{Pa:1,kPa:1000,MPa:1e6,bar:1e5,atm:101325,psi:6894.757293},
energy:{J:1,kJ:1000,MJ:1e6,Wh:3600,kWh:3.6e6,cal:4.184},
power:{W:1,kW:1000,MW:1e6,hp:745.699872},
time:{s:1,min:60,h:3600,day:86400},
frequency:{Hz:1,kHz:1000,MHz:1e6,rpm:1/60},
angle:{deg:1,rad:180/Math.PI}
};
export const unitGroups=groups;
export function evaluateExpression(input){
 const s=String(input).replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/').trim();
 if(!s||s.length>180)throw Error('Informe uma expressão válida.');
 const t=s.match(/(?:\d+(?:\.\d*)?|\.\d+)|[a-zA-Z]+|[()+\-*/^%]/g)||[];
 if(t.join('')!==s.replace(/\s/g,''))throw Error('Caracteres não permitidos.');
 let i=0,peek=()=>t[i],take=()=>t[i++];
 const expr=()=>{let v=term();while(peek()==='+'||peek()==='-'){let o=take(),r=term();v=o==='+'?v+r:v-r;}return v;};
 const term=()=>{let v=unary();while(['*','/','%'].includes(peek())){let o=take(),r=unary();if((o==='/'||o==='%')&&r===0)throw Error('Divisão por zero.');v=o==='*'?v*r:o==='/'?v/r:v%r;}return v;};
 const unary=()=>peek()==='-'?(take(),-unary()):peek()==='+'?(take(),unary()):power();
 const power=()=>{let v=primary();if(peek()==='^'){take();v=v**unary();}return v;};
 const primary=()=>{let x=take();if(x==='('){let v=expr();if(take()!==')')throw Error('Parênteses não correspondidos.');return v;}
 if(x===undefined)throw Error('Expressão incompleta.');if(/^\d/.test(x)||/^\.\d/.test(x))return Number(x);
 if(/^[a-z]+$/i.test(x)){let n=x.toLowerCase();if(n==='pi')return Math.PI;if(n==='e')return Math.E;if(take()!=='(')throw Error('Use parênteses na função.');
 let a=expr();if(take()!==')')throw Error('Parênteses não correspondidos.');
 let f={sin:v=>Math.sin(v*Math.PI/180),cos:v=>Math.cos(v*Math.PI/180),tan:v=>Math.tan(v*Math.PI/180),sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp};
 if(!f[n])throw Error('Função não reconhecida: '+n);if(['sqrt','ln','log'].includes(n)&&a<0)throw Error('Argumento inválido.');return f[n](a);}throw Error('Expressão inválida.');};
 let v=expr();if(i!==t.length||!Number.isFinite(v))throw Error('Expressão inválida ou resultado não finito.');return v;
}
export function convertUnit(value,from,to){
 let n=Number(value);if(!Number.isFinite(n))throw Error('Valor numérico inválido.');if(from===to)return n;
 if(['C','F','K'].includes(from)&&['C','F','K'].includes(to)){let c=from==='C'?n:from==='F'?(n-32)*5/9:n-273.15;return to==='C'?c:to==='F'?c*9/5+32:c+273.15;}
 let g=Object.values(groups).find(x=>x[from]!==undefined&&x[to]!==undefined);if(!g)throw Error('Unidades incompatíveis.');return n*g[from]/g[to];
}
const positive=(v,label)=>{v=Number(v);if(!Number.isFinite(v)||v<=0)throw Error(label+' deve ser maior que zero.');return v;};
export const calculateTurningRpm=(vc,d)=>1000*positive(vc,'Vc')/(Math.PI*positive(d,'Diâmetro'));
export const calculateFeedRate=(f,n)=>positive(f,'Avanço')*positive(n,'Rotação');
export const calculateMillingFeed=(fz,z,n)=>positive(fz,'fz')*positive(z,'Dentes')*positive(n,'Rotação');
export const calculateTorque=(p,n)=>9550*positive(p,'Potência')/positive(n,'Rotação');
export function calculateOhmsLaw({voltage,current,resistance}){
 const v={voltage,current,resistance},known=Object.values(v).filter(x=>x!==undefined&&x!==null&&x!=='');
 if(known.length<2)throw Error('Informe duas grandezas.');let r={voltage:Number(voltage),current:Number(current),resistance:Number(resistance)};
 for(let k in r)if(!Number.isFinite(r[k]))r[k]=null;
 if(r.voltage===null)r.voltage=r.current*r.resistance;else if(r.current===null)r.current=r.voltage/r.resistance;else if(r.resistance===null)r.resistance=r.voltage/r.current;
 if(!Object.values(r).every(Number.isFinite)||r.resistance===0)throw Error('Valores inválidos para a Lei de Ohm.');
 r.power=r.voltage*r.current;return r;
}
export function calculateEquivalentResistance(values,mode='series'){
 const a=values.map((v,i)=>positive(v,'R'+(i+1)));if(!a.length)throw Error('Informe resistências.');
 if(mode==='series')return a.reduce((s,v)=>s+v,0);if(mode==='parallel')return 1/a.reduce((s,v)=>s+1/v,0);throw Error('Associação inválida.');
}