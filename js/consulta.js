/* Consulta pública do resultado: qualquer pessoa abre pelo link ou QR Code, sem login.
   Lê eventos/<EVENTO>/publico/resultado (só nome, número, categoria e tempo). */
import {firebaseConfig,EVENTO} from './firebase-config.js?v=10';
const FB='https://www.gstatic.com/firebasejs/10.14.1/';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const FAIXAS=['16 a 29','30 a 39','40 a 49','50 a 59','60+'];
let D=null,sel=null;

function fmt(ms){if(ms==null)return '—';const t=Math.floor(ms/1000),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60,c=Math.floor(ms%1000/10);
  return (h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+String(s).padStart(2,'0')+'.'+String(c).padStart(2,'0');}
const sx=x=>x==='M'?'Masc.':'Fem.';
const fin=regra=>D.corredores.filter(c=>c.ms!=null&&regra(c)).sort((a,b)=>a.ms-b.ms);
const pos=(c,regra)=>{const l=fin(regra);return {p:l.indexOf(c)+1,n:l.length};};
/* 1º ao 5º do Geral Masc./Fem. não entram na faixa de idade (a faixa começa no próximo). Cidade é à parte. */
const noGeral=c=>D.naoAc!==false&&c.ms!=null&&pos(c,x=>x.sx===c.sx).p<=5;
const naFaixa=(c,f,s)=>c.fx===f&&c.sx===s&&!noGeral(c);

function mostrar(dados){
  D=dados;
  if(!D||D.oculto){$('#qCorpo').hidden=true;msg(D?.oculto?'O organizador ainda não liberou a consulta do resultado.':'O resultado ainda não foi publicado. Volte depois da largada.');if(D?.titulo)titulo(D);return;}
  titulo(D);
  const cor=D.cor||'#E2B454';document.documentElement.style.setProperty('--yellow',cor);
  $('#qStatus').textContent=D.status==='final'?'Resultado final':D.status==='parcial'?'Parcial · prova em andamento':'Prova ainda não começou';
  $('#qStatus').className='pill '+(D.status==='final'?'ok':D.status==='parcial'?'run':'');
  $('#qMsg').hidden=true;$('#qCorpo').hidden=false;$('#qCorpo').style.display='flex';
  buscar();if(sel)ficha(D.corredores.find(c=>c.n===sel)||null);podios();
}
function titulo(d){
  const t=d.titulo||'Corrida',k=(d.destaque||'').trim(),i=k?t.toLowerCase().indexOf(k.toLowerCase()):-1;
  $('#qTitulo').innerHTML=i<0?esc(t):esc(t.slice(0,i))+'<span>'+esc(t.slice(i,i+k.length))+'</span>'+esc(t.slice(i+k.length));
  const dt=d.data?d.data.split('-').reverse().join('/'):'';
  $('#qSub').textContent=['Consulta de resultado',dt,d.cidade?d.cidade+(d.uf?'/'+d.uf:''):''].filter(Boolean).join(' · ');
  document.title=t+' · Consulta';
}
function msg(t){$('#qMsg').textContent=t;$('#qMsg').hidden=false;}
function buscar(){
  const q=norm($('#qBusca').value);
  if(!q){$('#qAchados').innerHTML='';return;}
  const l=D.corredores.filter(c=>String(c.n)===q||norm(c.nome).includes(q)).slice(0,12);
  $('#qAchados').innerHTML=l.length?l.map(c=>`<button type="button" class="achado" data-n="${c.n}"><span class="num">${c.n}</span><span class="nm">${esc(c.nome)}</span><span class="t">${c.ms!=null?fmt(c.ms):c.dnf?'Não concluiu':'—'}</span></button>`).join(''):
    '<div class="empty">Ninguém encontrado. Confira o nome ou o número de peito.</div>';
}
function ficha(c){
  if(!c){$('#qFicha').innerHTML='';return;}
  const cat=`${c.fx} ${sx(c.sx)}`;
  const cid=[c.cid||(c.loc==null?null:c.loc?'Da cidade':'De fora'),c.eq].filter(Boolean).join(' · ');
  let corpo;
  if(c.ms==null){corpo=`<p class="muted" style="margin:0">${c.dnf?'Não concluiu a prova.':D.status==='aberta'?'A prova ainda não começou.':'Ainda não cruzou a chegada.'}</p>`;}
  else{
    const g=pos(c,()=>true),s=pos(c,x=>x.sx===c.sx),ng=noGeral(c),k=ng?null:pos(c,x=>naFaixa(x,c.fx,c.sx));
    const lc=c.loc==null?null:pos(c,x=>x.loc===c.loc&&x.sx===c.sx);
    corpo=`<div class="tempo">${fmt(c.ms)}</div><div class="posis">
      <div><span>Geral</span><b>${g.p}º</b><small>de ${g.n}</small></div>
      <div><span>${c.sx==='M'?'Masculino':'Feminino'}</span><b>${s.p}º</b><small>de ${s.n}</small></div>
      ${k?`<div><span>Categoria ${esc(cat)}</span><b>${k.p}º</b><small>de ${k.n}</small></div>`:`<div><span>Categoria ${esc(cat)}</span><b>Pódio geral</b><small>já premiado no ${c.sx==='M'?'Masculino':'Feminino'}</small></div>`}
      ${lc?`<div><span>${cid} ${sx(c.sx)}</span><b>${lc.p}º</b><small>de ${lc.n}</small></div>`:''}</div>`;
  }
  $('#qFicha').innerHTML=`<div class="ficha"><div><div class="eyebrow">Nº ${c.n} · ${esc(cat)}${cid?' · '+cid:''}</div><h2 style="margin-top:6px">${esc(c.nome)}</h2></div>${corpo}</div>`;
  if(D.status!=='aberta')$('#qFicha').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function podios(){
  const cats=[['Geral Masculino',c=>c.sx==='M'],['Geral Feminino',c=>c.sx==='F']];
  FAIXAS.forEach(f=>['M','F'].forEach(s=>cats.push([`${f} ${sx(s)}`,c=>naFaixa(c,f,s)])));
  if(D.corredores.some(c=>c.loc!=null))['M','F'].forEach(s=>cats.push([`${D.cidade||'Da cidade'} ${sx(s)}`,c=>c.loc===1&&c.sx===s]));
  const html=cats.map(([n,r])=>{const l=fin(r).slice(0,5);if(!l.length)return '';
    return `<details class="cat"><summary>${esc(n)} <span class="muted">· ${fin(r).length} concluíram</span></summary><ol>${l.map(c=>`<li><b>${esc(c.nome)}</b><span class="t">${fmt(c.ms)}</span></li>`).join('')}</ol></details>`;}).join('');
  const eq=(D.equipes||[]);
  const htmlEq=eq.length?`<details class="cat" open><summary>Equipes <span class="muted">· por atletas inscritos</span></summary><ol>${eq.map(e=>`<li><b>${esc(e.nome)}</b><span class="t">${e.n} ${e.n>1?'atletas':'atleta'}</span></li>`).join('')}</ol></details>`:'';
  $('#qPodios').innerHTML=(html+htmlEq)||'<div class="empty">Os pódios aparecem quando os corredores começarem a chegar.</div>';
}
$('#qBusca').addEventListener('input',buscar);
$('#qAchados').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;sel=+b.dataset.n;ficha(D.corredores.find(c=>c.n===sel));});

(async()=>{
  if(!firebaseConfig.apiKey||firebaseConfig.apiKey.startsWith('COLE')){   // modo local: lê o que o app salvou neste aparelho
    let L=null;try{L=JSON.parse(localStorage.getItem('ecd-run-local'));}catch(e){}
    mostrar(L?.publico||null);
    window.addEventListener('storage',e=>{if(e.key==='ecd-run-local'){try{mostrar(JSON.parse(e.newValue).publico);}catch(x){}}});
    return;
  }
  try{
    const [app,F]=await Promise.all([import(FB+'firebase-app.js'),import(FB+'firebase-firestore.js')]);
    const db=F.getFirestore(app.initializeApp(firebaseConfig));
    F.onSnapshot(F.doc(db,'eventos',EVENTO,'publico','resultado'),s=>mostrar(s.exists()?s.data():null),e=>{console.error(e);msg('Não consegui carregar o resultado. Tente de novo em instantes.');});
  }catch(e){console.error(e);msg('Sem internet. Conecte e abra de novo.');}
})();
