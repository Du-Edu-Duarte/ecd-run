/* ECD Run · cronometragem de corrida com largada geral, categorias por idade e por cidade.
   Os dados ficam na nuvem (Firebase) e são sincronizados por js/nuvem.js. S é a cópia em memória. */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hojeISO=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
let S={participantes:[],prova:null,config:null};
const novoId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const LOGO_PADRAO=document.querySelector('.logo').src;
const CFG_PADRAO={titulo:'ECD Run',destaque:'Run',sub:'Cronometragem e classificação da corrida',logo:null,cor:'#E2B454',
  data:hojeISO(),cidade:'',uf:'',idadeMin:16,publico:true,naoAcumula:true};
S.config={...CFG_PADRAO};
const CORES=[['#E2B454','Dourado'],['#FFD21A','Amarelo'],['#FF8A1F','Laranja'],['#C6F432','Verde-limão'],['#FF4D4D','Vermelho'],['#3DA5FF','Azul'],['#FF5FB4','Rosa'],['#F2F2F2','Branco']];
let tab='prova',filtro='todos',editId=null,confirmAction=null;
const TOP=3; // pódio: 1º ao 3º

/* ---------- idade, faixa e cidade ---------- */
const FAIXAS=[[16,29],[30,39],[40,49],[50,59],[60,null]];
const faixaNome=f=>f[1]==null?`${f[0]}+`:`${f[0]} a ${f[1]}`;
function idadeEm(nasc,data){
  if(!nasc)return null;const [a,m,d]=nasc.split('-').map(Number),[A,M,D]=(data||hojeISO()).split('-').map(Number);
  return A-a-((M<m||(M===m&&D<d))?1:0);
}
const idade=p=>idadeEm(p.nasc,S.config.data);
const faixaDe=p=>{const i=idade(p);if(i==null)return null;return FAIXAS.find(f=>i>=f[0]&&(f[1]==null||i<=f[1]))||null;};
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const temCidade=()=>!!norm(S.config.cidade);
const cidadeDe=p=>(p.cidade||(p.mora==='s'?S.config.cidade:'')).trim();
const local=p=>temCidade()&&(norm(cidadeDe(p))===norm(S.config.cidade)||(!p.cidade&&p.mora==='s'));
const cidadeTxt=p=>cidadeDe(p)||(temCidade()?'De fora':'—');
const sexoTxt=p=>p.sexo==='M'?'Masc.':p.sexo==='F'?'Fem.':'—';
const catCurta=p=>{const f=faixaDe(p);return (f?faixaNome(f):'s/ idade')+' '+(p.sexo||'');};

/* Categorias de premiação: [chave, nome, regra, grupo]. Montadas conforme a configuração. */
function cats(){
  const c=[['todos','Geral',p=>true,'Geral'],['m','Masculino',p=>p.sexo==='M','Geral'],['f','Feminino',p=>p.sexo==='F','Geral']];
  FAIXAS.forEach(f=>['M','F'].forEach(sx=>c.push([`fx${f[0]}-${sx}`,`${faixaNome(f)} ${sx==='M'?'Masc.':'Fem.'}`,p=>p.sexo===sx&&faixaDe(p)===f,'Por idade'])));
  if(temCidade()){
    const cid=S.config.cidade.trim();
    c.push(['local-M','Morador Masc.',p=>local(p)&&p.sexo==='M','Moradores de '+cid],['local-F','Morador Fem.',p=>local(p)&&p.sexo==='F','Moradores de '+cid],
      ['local',`Todos os moradores`,p=>local(p),'Moradores de '+cid],
      ['fora-M','De fora Masc.',p=>!local(p)&&p.sexo==='M','De fora'],['fora-F','De fora Fem.',p=>!local(p)&&p.sexo==='F','De fora'],['fora','Todos de fora',p=>!local(p),'De fora']);
  }
  return c;
}
const catAtual=()=>cats().find(c=>c[0]===filtro)||cats()[0];
/* Premiação sem repetir: cada corredor recebe um prêmio só. A ordem decide quem fica com quem:
   Masculino e Feminino primeiro, depois as faixas de idade, depois da cidade/de fora por sexo.
   Quem já está no pódio Masculino ou Feminino não aparece de novo na categoria, e o pódio puxa o próximo colocado (4º, 5º...). */
/* Regra de corrida profissional: o 1º ao 3º do Geral Masculino e do Geral Feminino não entram nas faixas de idade
   (a faixa começa no próximo colocado). Os pódios da cidade são à parte: valem para todos da cidade, mesmo quem subiu no geral. */
const ehPremio=c=>c[0]==='m'||c[0]==='f'||c[0].startsWith('fx');
function premios(){
  const dono={};
  if(S.config.naoAcumula===false)return dono;
  cats().filter(ehPremio).forEach(c=>{
    const fin=S.participantes.filter(p=>c[2](p)&&estado(p)==='fin').sort((a,b)=>S.prova.res[a.id].ms-S.prova.res[b.id].ms);
    let lug=0;fin.forEach((p,i)=>{if(lug<TOP&&!dono[p.id]){lug++;dono[p.id]={k:c[0],nome:c[1],lugar:lug,posCat:i+1};}});
  });
  return dono;
}
/* Pódio de uma categoria: [{p, lugar, posCat}] */
function podio(c,pr=premios()){
  const fin=classificacao(c).fin;
  if(S.config.naoAcumula===false||!ehPremio(c))return fin.slice(0,TOP).map((p,i)=>({p,lugar:i+1,posCat:i+1}));
  return fin.map((p,i)=>({p,lugar:pr[p.id]?.k===c[0]?pr[p.id].lugar:0,posCat:i+1})).filter(x=>x.lugar);
}
const catsDoMural=()=>cats().filter(c=>ehPremio(c)||c[0]==='local-M'||c[0]==='local-F');
/* QR Code da consulta como imagem (sai igual na tela e no papel) */
function qrImg(txt,tam=132){
  if(!window.QRCode)return '';
  try{const d=document.createElement('div');new QRCode(d,{text:txt,width:tam,height:tam,correctLevel:QRCode.CorrectLevel.M});
    const cv=d.querySelector('canvas');const src=cv?cv.toDataURL('image/png'):d.querySelector('img')?.src;return src?`<img class="pr-qr" src="${src}" alt="QR Code da classificação">`:'';}catch(e){return '';}
}

const KEY_HIST='ecd-run-hist'; // "desfazer" vale só para as ações deste aparelho
function save(){try{localStorage.setItem(KEY_HIST,JSON.stringify(S.prova.hist.slice(-50)));}catch(e){}if(window.Nuvem)window.Nuvem.salvar(S);}

function fmt(ms,cs=true){
  if(ms==null)return '—';ms=Math.max(0,ms);
  const t=Math.floor(ms/1000),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60,c=Math.floor(ms%1000/10);
  const base=(h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+String(s).padStart(2,'0');
  return cs?base+'.'+String(c).padStart(2,'0'):base;
}
const fmtData=iso=>iso?iso.split('-').reverse().join('/'):'';
const cidTag=p=>{const c=cidadeDe(p);if(!c&&!temCidade())return '';return `<span class="tag ${local(p)?'loc':'nao'}" title="${local(p)?'Morador':'De fora'}">${esc(c||'De fora')}</span>`;};
const eqTag=p=>p.equipe?`<span class="tag eq">${esc(p.equipe)}</span>`:'';
const catTag=p=>`<span class="tag">${esc(catCurta(p))}</span>${cidTag(p)}`;

/* ---------- prova: largada geral ---------- */
const PROVA_NOVA=()=>({v:3,status:'aberta',largada:null,res:{},hist:[]});
S.prova=PROVA_NOVA();
try{S.prova.hist=JSON.parse(localStorage.getItem(KEY_HIST))||[];}catch(e){}
const getP=id=>S.participantes.find(x=>x.id===id);
function estado(p){
  const r=S.prova.res[p.id];
  if(r&&r.nc)return 'nc';if(r&&r.dnf)return 'dnf';if(r&&r.ms!=null)return 'fin';
  if(!S.prova.largada)return 'wait';
  return S.prova.status==='encerrada'?'nc':'run';
}
function contagem(){const n={wait:0,run:0,fin:0,dnf:0,nc:0};S.participantes.forEach(p=>n[estado(p)]++);return n;}
function terminou(){const n=contagem();return S.prova.status==='encerrada'||(!!S.prova.largada&&S.participantes.length>0&&n.run===0);}
function darLargada(){
  if(S.prova.largada||S.prova.status==='encerrada')return;
  if(!S.participantes.length){toast('Cadastre os corredores antes da largada');return;}
  S.prova.largada=Date.now();S.prova.status='largada';S.prova.hist.push({tipo:'largada'});save();
  toast(`Largada! ${S.participantes.length} corredores na pista`);renderProva();setTimeout(()=>$('#chegNum').focus(),50);
}
function chegada(id){
  const p=getP(id);if(!p||estado(p)!=='run')return;
  const ms=Date.now()-S.prova.largada;
  S.prova.res[id]={ms,dnf:false};S.prova.hist.push({tipo:'fim',id});save();
  const pos=posicoes()[id];toast(`Nº ${p.num} ${p.nome}: ${fmt(ms)} · ${pos}º geral`);renderProva(id);checarFim();
}
function chegadaPorNumero(){
  const v=$('#chegNum').value.trim();if(!v)return;
  const p=S.participantes.find(x=>String(x.num)===v);$('#chegNum').value='';
  if(!S.prova.largada){toast('A largada ainda não foi dada');return;}
  if(!p){toast(`Nenhum corredor com o nº ${v}`);return;}
  const e=estado(p);
  if(e==='fin'){toast(`Nº ${p.num} ${p.nome} já chegou (${fmt(S.prova.res[p.id].ms)})`);return;}
  if(e==='dnf'){toast(`Nº ${p.num} ${p.nome} está como não concluiu`);return;}
  if(e==='nc'){toast(`Nº ${p.num} ${p.nome} está como não compareceu`);return;}
  chegada(p.id);
}
function desistiu(id){
  const p=getP(id);if(!p||estado(p)!=='run')return;
  S.prova.res[id]={ms:null,dnf:true};S.prova.hist.push({tipo:'dnf',id});save();renderProva();checarFim();
}
function checarFim(){if(terminou()&&S.prova.status!=='encerrada'){S.prova.status='encerrada';save();renderProva();toast('Todos chegaram! Resultado final pronto');}}
function desfazer(){
  // Desfaz a última ação feita NESTE aparelho. Se outro aparelho já mexeu nesse corredor depois, pula.
  let h,p;
  while((h=S.prova.hist.pop())){
    if(h.tipo==='largada'){if(S.prova.largada)break;continue;}
    if(h.tipo==='encerrar'){if(S.prova.status==='encerrada')break;continue;}
    p=getP(h.id);const r=p&&S.prova.res[h.id];
    if(r&&((h.tipo==='fim'&&r.ms!=null)||(h.tipo==='dnf'&&r.dnf)))break;
  }
  if(!h){save();renderProva();toast('Nada para desfazer neste aparelho');return;}
  if(h.tipo==='encerrar'){
    (h.ids||[]).forEach(id=>{if(S.prova.res[id]&&S.prova.res[id].nc)delete S.prova.res[id];});
    S.prova.status='largada';toast(`Encerramento desfeito. ${(h.ids||[]).length} corredores voltaram para a pista.`);
  }else if(h.tipo==='largada'){
    if(Object.keys(S.prova.res).length){S.prova.hist.push(h);toast('Já há chegadas registradas. Use "Nova prova" para zerar.');return;}
    S.prova.largada=null;S.prova.status='aberta';toast('Largada desfeita');
  }else{delete S.prova.res[h.id];S.prova.status='largada';toast(`${h.tipo==='fim'?'Chegada':'Desistência'} de ${p.nome} desfeita. Ele volta para a pista.`);}
  save();renderProva();
}
/* Encerrar: quem ainda está "na pista" é quem não compareceu (ou não registrou chegada). Sai do resultado, dos pódios e da consulta. */
function encerrar(){
  const ids=S.participantes.filter(p=>estado(p)==='run').map(p=>p.id);
  ids.forEach(id=>{S.prova.res[id]={ms:null,dnf:false,nc:true};});
  S.prova.status='encerrada';S.prova.hist.push({tipo:'encerrar',ids});save();renderProva();
  toast(ids.length?`Prova encerrada. ${ids.length} ${ids.length>1?'inscritos que não compareceram saíram':'inscrito que não compareceu saiu'} do resultado e dos pódios.`:'Prova encerrada');
}
function pedirEncerrar(){
  const n=contagem().run;
  pedirConfirmacao(n?`Ainda há ${n} ${n>1?'corredores':'corredor'} sem chegada registrada. Ao encerrar, ${n>1?'eles serão marcados':'ele será marcado'} como "Não compareceu", o tempo para e ${n>1?'saem':'sai'} do resultado e dos pódios. Encerrar a prova?`:'Encerrar a prova? Todos já têm chegada registrada.',encerrar);
}
function pedirConfirmacao(msg,fn){confirmAction=fn;$('#confirmMsg').textContent=msg;$('#confirmBox').hidden=false;}
function fecharConfirmacao(){confirmAction=null;$('#confirmBox').hidden=true;}

function renderProva(flashId){
  const st=S.prova.status,n=contagem(),larg=!!S.prova.largada;
  $('#sumWait').textContent=S.participantes.length;$('#sumRun').textContent=n.run;$('#sumFin').textContent=n.fin+(n.dnf?` +${n.dnf}`:'');$('#sumWait').textContent=S.participantes.length-n.nc;
  const pill=$('#status');
  pill.textContent=st==='encerrada'?'Encerrada':larg?`${n.run} na pista`:'Pronta para largar';
  pill.className='pill '+(st==='encerrada'?'ok':larg?'run':'');
  $('#btnLargada').hidden=larg||st==='encerrada';
  $('#formCheg').hidden=!larg||st==='encerrada';
  $('#clock').classList.toggle('run',larg&&st!=='encerrada');
  if(!larg)$('#clock').innerHTML='00:00<span class="cs">.00</span>';
  $('#btnUndo').hidden=!S.prova.hist.length;
  $('#btnEnd').hidden=st==='encerrada'||!larg;
  $('#btnNew').hidden=!larg;
  $('#provaHint').textContent=st==='encerrada'?'Prova encerrada. Veja a aba Resultado.':larg?'Digite o nº de peito e aperte Enter, ou toque no corredor quando ele cruzar a chegada.':'Quando todos estiverem prontos, toque em Dar a largada. O tempo de todos começa junto.';
  if(!S.participantes.length){$('#grid').innerHTML='<div class="empty" style="grid-column:1/-1">Nenhum corredor cadastrado. Vá em <b>Cadastro</b> para adicionar.</div>';return;}
  const q=$('#busca').value.trim().toLowerCase();
  const lista=S.participantes.filter(p=>!q||p.nome.toLowerCase().includes(q)||String(p.num)===q);
  const ordemE={run:0,wait:1,fin:2,dnf:3,nc:4},pos=posicoes(),res=S.prova.res;
  lista.sort((a,b)=>{const ea=estado(a),eb=estado(b);
    if(ea!==eb)return ordemE[ea]-ordemE[eb];
    if(ea==='fin')return res[a.id].ms-res[b.id].ms; return a.num-b.num;});
  if(!lista.length){$('#grid').innerHTML='<div class="empty" style="grid-column:1/-1">Ninguém encontrado com essa busca.</div>';return;}
  const fl=id=>flashId===id?' flash':'';
  $('#grid').innerHTML=lista.map(p=>{
    const e=estado(p);
    if(e==='run')return `<button type="button" class="pc run${fl(p.id)}" data-fim="${p.id}" aria-label="Registrar chegada de ${esc(p.nome)}"><span class="num">${p.num}</span><span class="nm">${esc(p.nome)}</span><span class="sub">${catTag(p)}</span><span class="sub" style="grid-column:2"><span class="go">Toque na chegada</span></span><span class="x" data-dnf="${p.id}" role="button" tabindex="0" title="Marcar desistência">Desistiu</span></button>`;
    if(e==='fin')return `<div class="pc fin${fl(p.id)}"><span class="num">${p.num}</span><span class="nm">${esc(p.nome)}</span><span class="sub"><span class="t">${fmt(res[p.id].ms)}</span><span>${pos[p.id]}º geral</span></span></div>`;
    if(e==='nc')return `<div class="pc dnf" style="opacity:.5"><span class="num">${p.num}</span><span class="nm">${esc(p.nome)}</span><span class="sub">${catTag(p)}<span>Não compareceu</span></span></div>`;
    if(e==='dnf')return `<div class="pc dnf"><span class="num">${p.num}</span><span class="nm">${esc(p.nome)}</span><span class="sub">${catTag(p)}<span>Não concluiu</span></span></div>`;
    return `<div class="pc idle"><span class="num">${p.num}</span><span class="nm">${esc(p.nome)}</span><span class="sub">${catTag(p)}</span></div>`;
  }).join('');
}
function tickClock(){
  if(!S.prova.largada)return;
  const fim=S.prova.status==='encerrada'?Math.max(0,...Object.values(S.prova.res).map(r=>r.ms||0)):Date.now()-S.prova.largada;
  const t=fmt(fim),i=t.lastIndexOf('.');$('#clock').innerHTML=t.slice(0,i)+'<span class="cs">'+t.slice(i)+'</span>';
}
function loop(){tickClock();requestAnimationFrame(loop);}

/* ---------- cadastro ---------- */
function proxNum(){return S.participantes.reduce((m,p)=>Math.max(m,p.num),0)+1;}
function lerNasc(txt){
  const m=String(txt).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)return null;
  const d=+m[1],mo=+m[2],a=+m[3],dt=new Date(a,mo-1,d);
  if(dt.getFullYear()!==a||dt.getMonth()!==mo-1||dt.getDate()!==d||a<1900)return null;
  return `${a}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function mascaraData(el){let v=el.value.replace(/\D/g,'').slice(0,8);if(v.length>4)v=v.slice(0,2)+'/'+v.slice(2,4)+'/'+v.slice(4);else if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);el.value=v;}
function infoNasc(){
  const iso=lerNasc($('#cNasc').value),el=$('#cNascInfo');
  if(!iso){el.textContent=$('#cNasc').value.length>=10?'Data inválida. Use dd/mm/aaaa.':'';return;}
  const i=idadeEm(iso,S.config.data),f=FAIXAS.find(x=>i>=x[0]&&(x[1]==null||i<=x[1]));
  el.textContent=i<S.config.idadeMin?`${i} anos na data da prova: abaixo da idade mínima (${S.config.idadeMin}).`:`${i} anos na data da prova · categoria ${f?faixaNome(f):'—'}`;
}
/* Cidade onde mora: atalhos com a cidade da prova e as que mais aparecem. A cidade define "Da cidade" ou "De fora". */
function cidadesUsadas(){
  const n={};S.participantes.forEach(p=>{const c=cidadeDe(p);if(c)n[c]=(n[c]||0)+1;});
  return Object.keys(n).sort((a,b)=>n[b]-n[a]||a.localeCompare(b));
}
function pintarMora(){
  const tem=temCidade(),cp=S.config.cidade.trim(),v=$('#cCidade').value.trim();
  $('#lbCid').innerHTML=tem?'Cidade onde mora':'Cidade onde mora <span class="muted">(opcional)</span>';
  const lista=[...(tem?[cp]:[]),...cidadesUsadas().filter(c=>norm(c)!==norm(cp))].slice(0,7);
  $('#cidChips').innerHTML=lista.map(c=>`<button type="button" class="chip${norm(c)===norm(cp)?' casa':''}" data-cid="${esc(c)}" aria-pressed="${norm(c)===norm(v)}">${esc(c)}</button>`).join('');
  $('#cCidInfo').innerHTML=!tem||!v?'':norm(v)===norm(cp)?`Entra em <b>Moradores (${esc(cp)})</b>`:`Entra em <b>De fora</b>`;
}
function salvarCad(e){
  e.preventDefault();
  const nome=$('#cNome').value.trim().replace(/\s+/g,' '),tel=$('#cTel').value.trim();
  const sx=document.querySelector('input[name=sexo]:checked'),sexo=sx?sx.value:'';
  const nasc=lerNasc($('#cNasc').value);
  let cidade=$('#cCidade').value.trim().replace(/\s+/g,' ');
  const igual=cidadesUsadas().concat(S.config.cidade.trim()).find(c=>c&&norm(c)===norm(cidade));if(igual)cidade=igual; // mesma grafia para todos
  const mora=temCidade()&&cidade?(norm(cidade)===norm(S.config.cidade)?'s':'n'):'';
  const equipe=$('#cEquipe').value.trim().replace(/\s+/g,' ');
  let num=$('#cNum').value.trim();
  const erro=m=>{$('#cErr').textContent=m;};
  if(nome.length<3)return erro('Digite o nome do corredor.');
  if(!sexo)return erro('Marque o sexo (define a categoria).');
  if(!nasc)return erro('Digite a data de nascimento no formato dd/mm/aaaa.');
  const i=idadeEm(nasc,S.config.data);
  if(i<S.config.idadeMin)return erro(`Idade mínima: ${S.config.idadeMin} anos na data da prova (${fmtData(S.config.data)}).`);
  if(i>110)return erro('Confira o ano de nascimento.');
  if(temCidade()&&!cidade)return erro(`Informe a cidade onde mora (separa quem é de ${S.config.cidade.trim()} e quem é de fora).`);
  num=num?parseInt(num,10):(editId?getP(editId).num:proxNum());
  if(!(num>0))return erro('O número de peito precisa ser um número.');
  if(S.participantes.some(p=>p.num===num&&p.id!==editId))return erro(`O número ${num} já está com outro corredor.`);
  if(S.participantes.some(p=>p.nome.toLowerCase()===nome.toLowerCase()&&p.id!==editId))return erro('Já existe um corredor com esse nome.');
  const dados={nome,sexo,nasc,mora,cidade,equipe,tel,num};
  if(editId){Object.assign(getP(editId),dados);toast('Cadastro atualizado');}
  else{S.participantes.push({id:novoId(),...dados});toast(`${nome} cadastrado com o nº ${num}`);}
  save();limparForm();renderCad();renderProva();
  $('#cNome').focus();
}
function limparForm(){editId=null;$('#formCad').reset();pintarMora();['#cErr','#cNascInfo'].forEach(s=>$(s).textContent='');$('#formTitle').textContent='Novo corredor';$('#btnSalvar').textContent='Cadastrar corredor';$('#btnCancelEdit').hidden=true;$('#cNum').placeholder='Automático: '+proxNum();}
function editar(id){
  const p=getP(id);editId=id;
  $('#cNome').value=p.nome;$('#cTel').value=p.tel||'';$('#cNum').value=p.num;
  $('#sM').checked=p.sexo==='M';$('#sF').checked=p.sexo==='F';$('#cNasc').value=fmtData(p.nasc);
  $('#cCidade').value=cidadeDe(p);$('#cEquipe').value=p.equipe||'';
  infoNasc();pintarMora();
  $('#formTitle').textContent='Editar corredor';$('#btnSalvar').textContent='Salvar alterações';$('#btnCancelEdit').hidden=false;$('#cErr').textContent='';$('#cNome').focus();
}
let removendo=null;
function renderCad(){
  const ps=[...S.participantes].sort((a,b)=>a.num-b.num);
  const m=ps.filter(p=>p.sexo==='M').length,lc=ps.filter(local).length;
  $('#nCad').textContent=`(${ps.length})`;
  $('#cadStats').innerHTML=`<div class="stat"><b>${ps.length}</b>Total</div><div class="stat"><b>${m}</b>Masc.</div><div class="stat"><b>${ps.length-m}</b>Fem.</div>`+
    (temCidade()?`<div class="stat"><b>${lc}</b>Moradores</div><div class="stat"><b>${ps.length-lc}</b>De fora</div>`:'');
  $('#cidadeAviso').hidden=temCidade();pintarMora();
  $('#cidades').innerHTML=cidadesUsadas().map(c=>`<option value="${esc(c)}"></option>`).join('');
  $('#equipes').innerHTML=[...new Set(ps.map(p=>p.equipe).filter(Boolean))].sort().map(c=>`<option value="${esc(c)}"></option>`).join('');
  const vistos={},rep=[];ps.forEach(p=>{if(vistos[p.num]&&!rep.includes(p.num))rep.push(p.num);vistos[p.num]=1;});
  $('#dupBox').hidden=!rep.length;
  $('#dupBox').innerHTML=rep.length?`<span>Número de peito repetido: <b>${rep.join(', ')}</b>. Dois aparelhos cadastraram ao mesmo tempo. Edite um deles.</span>`:'';
  const sem=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const qc=sem($('#buscaCad')?$('#buscaCad').value.trim():'');
  const todos=ps.length;
  if(qc){const so=qc.replace(/\D/g,'');ps.splice(0,ps.length,...ps.filter(p=>String(p.num)===qc||sem(p.nome).includes(qc)||sem(p.equipe).includes(qc)||sem(p.cidade).includes(qc)||(so.length>=4&&String(p.tel||'').replace(/\D/g,'').includes(so))));}
  if($('#buscaCadInfo'))$('#buscaCadInfo').textContent=qc?`${ps.length} de ${todos} encontrado${ps.length!==1?'s':''}`:'';
  $('#tblCad').innerHTML=`<thead><tr><th class="num">Nº</th><th>Nome</th><th>Categoria</th><th>Idade</th><th>Cidade</th><th>Equipe</th><th>Telefone</th><th></th></tr></thead><tbody>${
    ps.length?ps.map(p=>`<tr><td class="num"><span class="bign">${p.num}</span></td><td><b>${esc(p.nome)}</b></td><td><span class="tag">${esc(catCurta(p))}</span></td><td class="muted">${idade(p)??'—'} anos</td><td>${cidTag(p)||'—'}</td><td class="muted">${esc(p.equipe)||'—'}</td><td class="muted">${esc(p.tel)||'—'}</td>
    <td><div class="rowact">${removendo===p.id?`<span class="muted" style="align-self:center">Remover o nº ${p.num}?</span><button type="button" class="btn sm danger" data-delok="${p.id}" data-ajustar="1" title="Os números maiores descem 1 para não ficar buraco">Sim, ajustar nº</button><button type="button" class="btn sm ghost" data-delok="${p.id}" title="Os outros continuam com o mesmo número">Sim, manter nº</button><button type="button" class="btn sm ghost" data-delno="1">Não</button>`:
    `<button type="button" class="btn sm" data-edit="${p.id}">Editar</button><button type="button" class="btn sm ghost" data-del="${p.id}" ${S.prova.res[p.id]?'disabled title="Já tem tempo registrado"':''}>Remover</button>`}</div></td></tr>`).join(''):
    (qc?'<tr><td colspan="8" style="padding:20px;text-align:center" class="muted">Nenhum corredor encontrado com essa busca.</td></tr>':'<tr><td colspan="8" style="padding:20px;text-align:center" class="muted">Nenhum corredor. Use o formulário para cadastrar.</td></tr>')}</tbody>`;
  if(!editId)$('#cNum').placeholder='Automático: '+proxNum();
}

/* ---------- resultado ---------- */
function posicoes(regra=()=>true){
  const fin=S.participantes.filter(p=>regra(p)&&estado(p)==='fin').sort((a,b)=>S.prova.res[a.id].ms-S.prova.res[b.id].ms);
  const o={};fin.forEach((p,i)=>o[p.id]=i+1);return o;
}
function classificacao(cat=catAtual()){
  const base=S.participantes.filter(cat[2]);
  const fin=base.filter(p=>estado(p)==='fin').sort((a,b)=>S.prova.res[a.id].ms-S.prova.res[b.id].ms);
  return {fin,dnf:base.filter(p=>estado(p)==='dnf'),corr:base.filter(p=>['run','wait'].includes(estado(p))),nc:base.filter(p=>estado(p)==='nc')};
}
/* Posição na faixa de idade sem contar quem já foi premiado em outro pódio */
function posCatValida(p,pr=premios()){
  const f=faixaDe(p);if(!f)return '—';
  if(S.config.naoAcumula===false)return (posCat(p)??'—')+'º';
  const k=`fx${f[0]}-${p.sexo}`;if(pr[p.id]&&pr[p.id].k!==k)return '—';
  const l=S.participantes.filter(x=>x.sexo===p.sexo&&faixaDe(x)===f&&estado(x)==='fin'&&!(pr[x.id]&&pr[x.id].k!==k)).sort((a,b)=>S.prova.res[a.id].ms-S.prova.res[b.id].ms);
  return (l.indexOf(p)+1)+'º';
}
const posCat=p=>{const f=faixaDe(p);return f?posicoes(x=>x.sexo===p.sexo&&faixaDe(x)===f)[p.id]:null;};
function renderFiltros(){
  const grupos={};cats().forEach(c=>(grupos[c[3]]=grupos[c[3]]||[]).push(c));
  $('#filters').innerHTML=(temCidade()?'':'<div class="demo" style="margin-bottom:8px"><span>Para ver a classificação <b>Morador Masc.</b> e <b>Morador Fem.</b>, coloque a cidade da prova em <b>Config.</b></span></div>')+Object.entries(grupos).map(([g,cs])=>`<div class="fgrp"><span class="fg">${g}</span>${cs.map(c=>`<button type="button" data-f="${c[0]}" aria-pressed="${c[0]===filtro}">${esc(c[1])}</button>`).join('')}</div>`).join('');
}
/* Classificação por equipe: quantidade de atletas inscritos (empate: mais atletas que concluíram, depois nome). */
function rankEquipes(){
  const g={};
  S.participantes.forEach(p=>{const nm=(p.equipe||'').trim();if(!nm)return;const k=norm(nm);
    const e=g[k]=g[k]||{nomes:{},n:0,M:0,F:0,fin:0};e.nomes[nm]=(e.nomes[nm]||0)+1;e.n++;e[p.sexo==='F'?'F':'M']++;if(estado(p)==='fin')e.fin++;});
  return Object.values(g).map(e=>({...e,nome:Object.entries(e.nomes).sort((a,b)=>b[1]-a[1])[0][0]}))
    .sort((a,b)=>b.n-a.n||b.fin-a.fin||a.nome.localeCompare(b.nome));
}
function renderResumo(){
  const linhas=[['Geral',p=>true],...FAIXAS.map(f=>[faixaNome(f),p=>faixaDe(p)===f])];
  if(temCidade())linhas.push([`Moradores`,local],['De fora',p=>!local(p)]);
  const cel=(r,sx)=>{const b=S.participantes.filter(p=>r(p)&&(!sx||p.sexo===sx)),c=b.filter(p=>estado(p)==='fin').length;return `<td class="num">${b.length}${S.prova.largada?` <span class="muted">· ${c}</span>`:''}</td>`;};
  $('#tblResumo').innerHTML=`<thead><tr><th>Categoria</th><th class="num">Masc.</th><th class="num">Fem.</th><th class="num">Total</th></tr></thead><tbody>${linhas.map(([n,r])=>`<tr><td><b>${esc(n)}</b></td>${cel(r,'M')}${cel(r,'F')}${cel(r)}</tr>`).join('')}</tbody>`;
  $('#resumoHint').textContent=S.prova.largada?'Inscritos · concluíram':'Inscritos por categoria';
  const grupo=(titulo,chave)=>{const n={};S.participantes.forEach(p=>{const k=chave(p);if(k)(n[k]=n[k]||{M:0,F:0}),n[k][p.sexo==='F'?'F':'M']++;});
    const l=Object.entries(n).sort((a,b)=>(b[1].M+b[1].F)-(a[1].M+a[1].F)||a[0].localeCompare(b[0]));
    return l.length?`<thead><tr><th>${titulo}</th><th class="num">Masc.</th><th class="num">Fem.</th><th class="num">Total</th></tr></thead><tbody>${l.map(([k,v])=>`<tr><td><b>${esc(k)}</b></td><td class="num">${v.M}</td><td class="num">${v.F}</td><td class="num">${v.M+v.F}</td></tr>`).join('')}</tbody>`:'';};
  $('#tblCidades').innerHTML=grupo('Cidade',p=>cidadeDe(p));
  const eqs=rankEquipes();$('#cardEquipes').hidden=!eqs.length;$('#btnPrintEq').hidden=!eqs.length;
  $('#tblRankEq').innerHTML=eqs.length?`<thead><tr><th>Pos.</th><th>Equipe</th><th class="num">Inscritos</th><th class="num">Masc.</th><th class="num">Fem.</th>${S.prova.largada?'<th class="num">Concluíram</th>':''}</tr></thead><tbody>${
    eqs.map((e,i)=>`<tr class="${i<3?'eq-top eq'+(i+1):''}"><td><span class="pos">${i+1}º</span></td><td><b>${esc(e.nome)}</b></td><td class="num"><b>${e.n}</b></td><td class="num">${e.M}</td><td class="num">${e.F}</td>${S.prova.largada?`<td class="num">${e.fin}</td>`:''}</tr>`).join('')}</tbody>`:'';
}
function renderRes(){
  const st=S.prova.status,res=S.prova.res,{fin,dnf,corr,nc}=classificacao();
  if(!cats().some(c=>c[0]===filtro))filtro='todos';
  $('#resStatus').textContent=!S.prova.largada?'Prova ainda não começou':terminou()?'Resultado final':'Parcial · prova em andamento';
  const nomeFiltro=filtro==='todos'?'':' em '+catAtual()[1];
  renderFiltros();renderResumo();
  const cat=catAtual(),pr=premios(),pod=podio(cat,pr),pula=S.config.naoAcumula!==false&&ehPremio(cat);
  $('#naoAc').checked=S.config.naoAcumula!==false;
  $('#btnPrintCid').hidden=!temCidade();$('#btnPrintCid').textContent=`Imprimir moradores (${S.config.cidade.trim()})`;
  /* Na categoria, quem já foi premiado em outro pódio fica riscado e sem posição: a contagem recomeça no próximo (o 4º vira o 1º). */
  const ja=p=>pula&&!!pr[p.id]&&pr[p.id].k!==cat[0];
  const valem=fin.filter(p=>!ja(p)),posV={};valem.forEach((p,i)=>posV[p.id]=i+1);
  const nPul=fin.length-valem.length;
  $('#podNota').hidden=!nPul;
  $('#podNota').innerHTML=nPul?`<span><b>${nPul} ${nPul>1?'corredores já premiados':'corredor já premiado'}</b> em outra categoria (ex.: 1º ao 3º do Masculino/Feminino) ${nPul>1?'ficam riscados':'fica riscado'}. A classificação desta categoria começa no próximo colocado.</span>`:'';
  const extra=x=>'';
  $('#podium45').innerHTML=pod.slice(3).map(x=>`<div class="pod"><div class="place">${x.lugar}º</div><div class="nm">${esc(x.p.nome)}</div><div class="t">${fmt(res[x.p.id].ms)}</div>${extra(x)}</div>`).join('');
  $('#podium').innerHTML=pod.length?[1,0,2].map(i=>{const x=pod[i];return x?`<div class="pod p${i+1}"><div class="place">${i+1}º</div><div class="nm">${esc(x.p.nome)}</div><div class="t">${fmt(res[x.p.id].ms)}</div>${extra(x)}<div>${catTag(x.p)}${eqTag(x.p)}</div></div>`:'<div></div>';}).join(''):
    `<div class="empty" style="grid-column:1/-1">${!S.prova.largada?'A classificação aparece aqui quando os corredores começarem a chegar.':'Ninguém chegou ainda'+esc(nomeFiltro)+'.'}</div>`;
  const lider=valem[0]?res[valem[0].id].ms:0;
  const premioTxt=p=>{const w=pr[p.id];if(!w||S.config.naoAcumula===false)return '';
    return w.k===cat[0]?`<span class="tag pr">Pódio ${w.lugar}º</span>`:`<span class="tag ja" title="Não recebe de novo nesta categoria">Premiado: ${esc(w.nome)} ${w.lugar}º</span>`;};
  const rows=[...fin.map(p=>{const pj=ja(p),k=posV[p.id];
      return `<tr class="${k===1?'top1':''}${pj?' ja':''}"><td>${pj?'<span class="pos">—</span>':`<span class="pos">${k}º</span>`}</td><td class="num">${p.num}</td><td><b>${esc(p.nome)}</b>${p.equipe?`<div class="muted sm">${esc(p.equipe)}</div>`:''}</td><td>${cidTag(p)||'—'}</td><td><span class="tag">${esc(catCurta(p))}</span></td><td class="num"><b>${fmt(res[p.id].ms)}</b></td><td class="num muted">${pj||k===1?'—':'+'+fmt(res[p.id].ms-lider)}</td><td>${premioTxt(p)}</td></tr>`;}),
    ...corr.map(p=>`<tr><td class="muted">—</td><td class="num">${p.num}</td><td>${esc(p.nome)}${p.equipe?`<div class="muted sm">${esc(p.equipe)}</div>`:''}</td><td>${cidTag(p)||'—'}</td><td><span class="tag">${esc(catCurta(p))}</span></td><td class="num muted">${estado(p)==='run'?'na pista':'aguardando'}</td><td></td><td></td></tr>`),
    ...dnf.map(p=>`<tr><td class="muted">—</td><td class="num">${p.num}</td><td class="muted">${esc(p.nome)}${p.equipe?`<div class="muted sm">${esc(p.equipe)}</div>`:''}</td><td>${cidTag(p)||'—'}</td><td><span class="tag">${esc(catCurta(p))}</span></td><td class="num muted">Não concluiu</td><td></td><td></td></tr>`),
    ...(nc.length?[`<tr><td colspan="8" class="muted" style="padding:14px 8px"><details><summary style="cursor:pointer"><b>${nc.length}</b> ${nc.length>1?'inscritos não compareceram e ficaram':'inscrito não compareceu e ficou'} fora do resultado e dos pódios</summary><div style="margin-top:8px">${nc.map(p=>`Nº ${p.num} ${esc(p.nome)}`).join(' · ')}</div></details></td></tr>`]:[])];
  $('#tblRes').innerHTML=`<thead><tr><th>Pos.</th><th class="num">Nº</th><th>Nome / equipe</th><th>Cidade</th><th>Categoria</th><th class="num">Tempo</th><th class="num">Dif. p/ 1º</th><th>Premiação</th></tr></thead><tbody>${rows.join('')||'<tr><td colspan="8" class="muted" style="padding:18px;text-align:center">Sem corredores nessa categoria.</td></tr>'}</tbody>`;
  $('#linkConsulta').textContent=linkConsulta();$('#consultaBox').hidden=S.config.publico===false;
}
const linkConsulta=()=>window.LINK_CONSULTA||location.origin+location.pathname.replace(/[^/]*$/,'')+'consulta.html';
const MED=['🥇','🥈','🥉'];
function textoResultado(){
  const {fin,dnf}=classificacao(),res=S.prova.res;
  return `🏃 ${S.config.titulo.toUpperCase()}\nClassificação ${catAtual()[1]}${terminou()?'':' (parcial)'}\n\n`+
    fin.map((p,i)=>`${MED[i]||(i+1)+'º'} ${p.nome} — ${fmt(res[p.id].ms)}`).join('\n')+
    (dnf.length?`\n\nNão concluíram: ${dnf.map(p=>p.nome).join(', ')}`:'')+(S.config.publico!==false?`\n\nConsulte sua posição: ${linkConsulta()}`:'');
}
function textoPodios(){
  const res=S.prova.res;
  const pr=premios();
  const blocos=catsDoMural().map(c=>{const pod=podio(c,pr);
    return pod.length?`*${c[1].toUpperCase()}*\n`+pod.map(x=>`${MED[x.lugar-1]||x.lugar+'º'} ${x.p.nome}${x.p.equipe?' ('+x.p.equipe+')':''} — ${fmt(res[x.p.id].ms)}`).join('\n'):'';}).filter(Boolean);
  const eqs=rankEquipes().slice(0,TOP);
  if(eqs.length)blocos.push('*EQUIPES (ATLETAS INSCRITOS)*\n'+eqs.map((e,i)=>`${MED[i]||(i+1)+'º'} ${e.nome} — ${e.n} ${e.n>1?'atletas':'atleta'}`).join('\n'));
  return `🏃 ${S.config.titulo.toUpperCase()}\nPódios por categoria${terminou()?'':' (parcial)'}${S.config.naoAcumula!==false?'\nPremiação não acumulativa: cada atleta recebe um prêmio só.':''}\n\n`+(blocos.join('\n\n')||'Ninguém concluiu ainda.')+(S.config.publico!==false?`\n\nConsulte sua posição: ${linkConsulta()}`:'');
}

/* ---------- impressão para o mural ---------- */
function imprimir(tipo){
  const res=S.prova.res,c=S.config;
  const cab=`<header class="pr-head"><img src="${c.logo||LOGO_PADRAO}" alt=""><div><h1>${esc(c.titulo)}</h1><p>${fmtData(c.data)}${c.cidade?' · '+esc(c.cidade)+(c.uf?'/'+esc(c.uf):''):''} · ${tipo==='inscritos'?'Lista de inscritos · retirada de kit':terminou()?'Resultado final':'Resultado parcial'}</p></div></header>`;
  if(tipo==='inscritos'){
    /* Lista para a retirada do kit, com número de peito e os dados para conferir. Modo: todos A–Z, moradores por sexo, ou todos por sexo. */
    const modo=$('#kitModo')?.value||'todos',az=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR');
    const todos=[...S.participantes].sort(az),temEqI=todos.some(p=>p.equipe),temTel=todos.some(p=>p.tel),cid=c.cidade.trim();
    const tabela=(titulo,ps)=>!ps.length?'':`<section class="pr-sec"><h2>${esc(titulo)} <small>${ps.length} ${ps.length>1?'inscritos':'inscrito'}</small></h2><table class="pr-full pr-kit"><thead><tr><th>Nº</th><th>Nome</th><th>Sexo</th><th>Nascimento</th><th>Categoria</th><th>Cidade</th>${temEqI?'<th>Equipe</th>':''}${temTel?'<th>Telefone</th>':''}<th>Kit</th></tr></thead><tbody>${
      ps.map(p=>`<tr><td class="pr-pos">${p.num}</td><td><b>${esc(p.nome)}</b></td><td>${sexoTxt(p)}</td><td>${p.nasc?fmtData(p.nasc):'—'}${idade(p)!=null?' ('+idade(p)+')':''}</td><td>${esc(catCurta(p))}</td><td>${esc(cidadeDe(p))||'—'}</td>${temEqI?`<td>${esc(p.equipe)||''}</td>`:''}${temTel?`<td>${esc(p.tel)||''}</td>`:''}<td><span class="pr-box"></span></td></tr>`).join('')}</tbody></table></section>`;
    let corpoI;
    if(modo==='moradores'){
      corpoI=!temCidade()?'<p>Preencha a cidade da prova em Config. para separar os moradores.</p>':
        tabela(`Moradores de ${cid} · Masculino`,todos.filter(p=>local(p)&&p.sexo==='M'))+tabela(`Moradores de ${cid} · Feminino`,todos.filter(p=>local(p)&&p.sexo==='F'))||'<p>Nenhum morador cadastrado.</p>';
    }else if(modo==='sexo'){
      corpoI=tabela('Masculino',todos.filter(p=>p.sexo==='M'))+tabela('Feminino',todos.filter(p=>p.sexo==='F'))||'<p>Nenhum corredor cadastrado.</p>';
    }else{
      corpoI=tabela('Todos os inscritos · ordem alfabética',todos)||'<p>Nenhum corredor cadastrado.</p>';
    }
    $('#printArea').innerHTML=cab+`<p class="pr-nota">${todos.length} inscritos · ${todos.filter(p=>p.sexo==='M').length} masc. · ${todos.filter(p=>p.sexo==='F').length} fem.${temCidade()?` · ${todos.filter(local).length} moradores de ${esc(cid)}`:''}</p>`+corpoI+`<footer class="pr-foot"><span>Confira nome, nascimento e cidade antes de entregar o kit</span><span>${esc(c.titulo)} · ECD Run</span></footer>`;
    setTimeout(()=>window.print(),150);return;
  }
  if(tipo==='fichas'||tipo==='fichaBranco'){
    /* Ficha de inscrição em papel: em branco (para quem se inscreve na hora) ou já preenchida com os dados de cada inscrito, com assinatura de retirada do kit. */
    const linha=(rot,val,larg)=>`<div class="fi-c" style="flex:${larg||1}"><span>${rot}</span><b>${val?esc(val):'&nbsp;'}</b></div>`;
    const ficha=p=>`<section class="pr-ficha"><div class="fi-top"><img src="${c.logo||LOGO_PADRAO}" alt=""><div><h2>${esc(c.titulo)}</h2><p>Ficha de inscrição${c.data?' · '+fmtData(c.data):''}${c.cidade?' · '+esc(c.cidade):''}</p></div><div class="fi-num"><span>Nº de peito</span><b>${p&&p.num?p.num:'&nbsp;'}</b></div></div>
      <div class="fi-l">${linha('Nome completo',p&&p.nome,3)}</div>
      <div class="fi-l">${linha('Sexo',p?(p.sexo==='M'?'Masculino':p.sexo==='F'?'Feminino':''):'(\u00a0\u00a0\u00a0) Masc.\u00a0\u00a0\u00a0(\u00a0\u00a0\u00a0) Fem.')}${linha('Data de nascimento',p&&p.nasc?fmtData(p.nasc):'')}${linha('Categoria',p?catCurta(p):'')}</div>
      <div class="fi-l">${linha('Cidade onde mora',p&&cidadeDe(p),2)}${linha('Equipe / assessoria',p&&p.equipe,2)}</div>
      <div class="fi-l">${linha('Telefone / WhatsApp',p&&p.tel,2)}${linha('Tamanho da camiseta','',1)}</div>
      <p class="fi-termo">Declaro estar em condições de saúde para participar da prova e autorizo o uso da minha imagem na divulgação do evento.</p>
      <div class="fi-l fi-ass">${linha('Assinatura do atleta','',3)}${linha('Data','',1)}</div>
      <div class="fi-l fi-ass">${linha('Kit retirado por (nome)','',3)}${linha('Assinatura','',2)}</div></section>`;
    const fichas=tipo==='fichaBranco'?[ficha(null),ficha(null)]:[...S.participantes].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).map(ficha);
    $('#printArea').innerHTML=fichas.length?fichas.join(''):'<p>Nenhum corredor cadastrado.</p>';
    setTimeout(()=>window.print(),150);return;
  }
  let corpo='';
  const pr=premios(),na=S.config.naoAcumula!==false,temEq=S.participantes.some(p=>p.equipe);
  const lista=(titulo,ps,posTit)=>!ps.length?'':`<section class="pr-sec"><h2>${esc(titulo)} <small>${ps.length} ${ps.length>1?'atletas':'atleta'}</small></h2><table class="pr-full"><thead><tr><th>${posTit}</th><th>Nº</th><th>Nome</th>${temEq?'<th>Equipe</th>':''}<th>Cidade</th><th>Categoria</th><th>Pos. cat.</th>${na?'<th>Prêmio</th>':''}<th>Tempo</th></tr></thead><tbody>${
    ps.map((p,i)=>`<tr><td class="pr-pos">${i+1}º</td><td>${p.num}</td><td><b>${esc(p.nome)}</b></td>${temEq?`<td>${esc(p.equipe)}</td>`:''}<td>${esc(cidadeDe(p))}</td><td>${esc(catCurta(p))}</td><td>${posCatValida(p,pr)}</td>${na?`<td>${pr[p.id]&&(pr[p.id].k==='m'||pr[p.id].k==='f')?'Geral '+pr[p.id].lugar+'º':''}</td>`:''}<td class="pr-t">${fmt(res[p.id].ms)}</td></tr>`).join('')}</tbody></table></section>`;
  const fins=f=>S.participantes.filter(p=>f(p)&&estado(p)==='fin').sort((a,b)=>res[a.id].ms-res[b.id].ms);
  if(tipo==='podios'){
    corpo=catsDoMural().map(ct=>{const pod=podio(ct,pr);if(!pod.length)return '';
      return `<section class="pr-cat"><h2>${esc(ct[0]==='m'?'Geral Masculino':ct[0]==='f'?'Geral Feminino':ct[0]==='local-M'?'Morador Masc. ('+c.cidade.trim()+')':ct[0]==='local-F'?'Morador Fem. ('+c.cidade.trim()+')':ct[1])}</h2><table><tbody>${pod.map(x=>`<tr><td class="pr-pos">${x.lugar}º</td><td>${x.p.num}</td><td><b>${esc(x.p.nome)}</b><div class="pr-sub">${[cidadeDe(x.p),x.p.equipe].filter(Boolean).map(esc).join(' · ')}</div></td><td class="pr-t">${fmt(res[x.p.id].ms)}</td></tr>`).join('')}</tbody></table></section>`;}).join('')||'<p>Ninguém concluiu ainda.</p>';
    const eqs=rankEquipes().slice(0,TOP);
    if(eqs.length)corpo+=`<section class="pr-cat"><h2>Equipes · inscritos</h2><table><tbody>${eqs.map((e,i)=>`<tr><td class="pr-pos">${i+1}º</td><td><b>${esc(e.nome)}</b></td><td class="pr-t">${e.n} ${e.n>1?'atletas':'atleta'}</td></tr>`).join('')}</tbody></table></section>`;
    corpo=(na?'<p class="pr-nota">Faixas de idade: o 1º ao 3º do Geral Masculino e do Geral Feminino não entram; a faixa começa no próximo colocado.'+(temCidade()?` Pódio da cidade (${esc(c.cidade.trim())}) é à parte.`:'')+'</p>':'')+`<div class="pr-grid">${corpo}</div>`;
  }else if(tipo==='equipes'){
    const eqs=rankEquipes();
    corpo=eqs.length?`<section class="pr-sec"><h2>Classificação por equipe <small>pela quantidade de atletas inscritos</small></h2><table class="pr-full"><thead><tr><th>Pos.</th><th>Equipe</th><th>Inscritos</th><th>Masc.</th><th>Fem.</th><th>Concluíram</th></tr></thead><tbody>${
      eqs.map((e,i)=>`<tr><td class="pr-pos">${i+1}º</td><td><b>${esc(e.nome)}</b></td><td><b>${e.n}</b></td><td>${e.M}</td><td>${e.F}</td><td>${e.fin}</td></tr>`).join('')}</tbody></table></section>`:'<p>Nenhuma equipe cadastrada.</p>';
  }else if(tipo==='cidade'){
    const cid=c.cidade.trim();
    corpo=lista(`Morador Masc. (${cid})`,fins(p=>local(p)&&p.sexo==='M'),'Pos.')+lista(`Morador Fem. (${cid})`,fins(p=>local(p)&&p.sexo==='F'),'Pos.')||'<p>Ninguém da cidade concluiu ainda.</p>';
  }else{
    corpo=lista('Geral Masculino',fins(p=>p.sexo==='M'),'Pos.')+lista('Geral Feminino',fins(p=>p.sexo==='F'),'Pos.')||'<p>Ninguém concluiu ainda.</p>';
  }
  const qr=c.publico!==false?qrImg(linkConsulta()):'';
  $('#printArea').innerHTML=cab+corpo+(qr?`<footer class="pr-foot pr-foot-qr">${qr}<div><b>Escaneie e veja a classificação no celular</b><br>Procure seu nome ou número de peito. Atualiza na hora.<br><span class="pr-link">${esc(linkConsulta())}</span></div><span>${esc(c.titulo)} · ECD Run</span></footer>`
    :`<footer class="pr-foot"><span>Procure seu nome na lista</span><span>${esc(c.titulo)} · ECD Run</span></footer>`);
  setTimeout(()=>window.print(),150);
}

/* ---------- geral ---------- */
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600);}
function setTab(t){
  tab=t;document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));
  ['prova','cadastro','resultado','config'].forEach(x=>$('#tab-'+x).hidden=x!==t);
  if(t==='prova')renderProva();if(t==='cadastro')renderCad();if(t==='resultado')renderRes();if(t==='config')renderCfg();
}

/* ---------- configurações ---------- */
function tituloHTML(){
  const t=S.config.titulo||'Corrida',d=(S.config.destaque||'').trim();
  const i=d?t.toLowerCase().indexOf(d.toLowerCase()):-1;
  return i<0?esc(t):esc(t.slice(0,i))+'<span>'+esc(t.slice(i,i+d.length))+'</span>'+esc(t.slice(i+d.length));
}
function inkPara(hex){const n=parseInt(hex.slice(1),16),r=n>>16&255,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150?'#121000':'#FFFFFF';}
function aplicarConfig(){
  const c=S.config,root=document.documentElement.style;
  root.setProperty('--yellow',c.cor);
  root.setProperty('--yellow-soft',`color-mix(in srgb, ${c.cor} 20%, #0C0C0C)`);
  root.setProperty('--yellow-ink',inkPara(c.cor));
  const logo=c.logo||LOGO_PADRAO;
  document.querySelectorAll('.logo').forEach(l=>{l.src=logo;l.alt='Logo da '+c.titulo;});
  $('#appTitle').innerHTML=tituloHTML();$('#appSub').textContent=c.sub;
  if($('#cidChips'))pintarMora();
  document.title=c.titulo;
}
function renderCfg(){
  const c=S.config,set=(s,v)=>{if(document.activeElement!==$(s))$(s).value=v;};
  set('#cfgTitulo',c.titulo);set('#cfgDestaque',c.destaque);set('#cfgSub',c.sub);
  set('#cfgData',c.data);set('#cfgCidade',c.cidade);set('#cfgUf',c.uf);set('#cfgIdade',c.idadeMin);
  $('#cfgPublico').checked=c.publico!==false;
  $('#cfgCor').value=c.cor.length===7?c.cor:'#E2B454';
  $('#cfgLogoPrev').src=$('#prevLogo').src=c.logo||LOGO_PADRAO;
  $('#cfgLogoReset').hidden=!c.logo;
  $('#prevTitle').innerHTML=tituloHTML();
  $('#swatches').innerHTML=CORES.map(([hex,nome])=>`<button type="button" class="sw" data-cor="${hex}" style="background:${hex};--sw-ink:${inkPara(hex)}" aria-label="${nome}" title="${nome}" aria-pressed="${hex.toLowerCase()===c.cor.toLowerCase()}"></button>`).join('');
  $('#cfgLink').textContent=linkConsulta();
}
function mudarCfg(k,v){S.config[k]=v;save();aplicarConfig();renderCfg();}
function carregarFoto(file){
  if(!file)return;
  if(!file.type.startsWith('image/')){toast('Escolha um arquivo de imagem');return;}
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    const s=Math.min(img.width,img.height),cv=document.createElement('canvas');cv.width=cv.height=320;
    const ctx=cv.getContext('2d');ctx.fillStyle='#0C0C0C';ctx.fillRect(0,0,320,320);
    ctx.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,320,320);
    URL.revokeObjectURL(url);
    mudarCfg('logo',cv.toDataURL('image/jpeg',0.86));toast('Logo da corrida atualizada');
  };
  img.onerror=()=>{URL.revokeObjectURL(url);toast('Não consegui abrir essa imagem. Tente outra.');};
  img.src=url;
}

document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
$('#btnLargada').onclick=darLargada;
$('#formCheg').addEventListener('submit',e=>{e.preventDefault();chegadaPorNumero();$('#chegNum').focus();});
$('#btnUndo').onclick=desfazer;
$('#btnEnd').onclick=pedirEncerrar;
$('#btnNew').onclick=()=>pedirConfirmacao('Começar uma nova prova? A largada e os tempos serão apagados. Os cadastros continuam.',()=>{S.prova=PROVA_NOVA();save();renderProva();renderCad();});
$('#confirmYes').onclick=()=>{const f=confirmAction;fecharConfirmacao();if(f)f();};
$('#confirmNo').onclick=fecharConfirmacao;
$('#busca').oninput=()=>renderProva();
$('#buscaCad').oninput=()=>renderCad();
$('#grid').addEventListener('click',e=>{
  const d=e.target.closest('[data-dnf]');if(d){e.stopPropagation();desistiu(d.dataset.dnf);return;}
  const f=e.target.closest('[data-fim]');if(!f)return;
  if($('#busca').value)$('#busca').value='';
  chegada(f.dataset.fim);
});
$('#grid').addEventListener('keydown',e=>{const d=e.target.closest('[data-dnf]');if(d&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();desistiu(d.dataset.dnf);}});
$('#formCad').addEventListener('submit',salvarCad);
$('#btnCancelEdit').onclick=limparForm;
$('#cNasc').addEventListener('input',e=>{mascaraData(e.target);infoNasc();});
$('#cCidade').addEventListener('input',pintarMora);
$('#cidChips').addEventListener('click',e=>{const b=e.target.closest('[data-cid]');if(!b)return;$('#cCidade').value=b.dataset.cid;pintarMora();$('#cEquipe').focus();});
$('#naoAc').onchange=e=>{mudarCfg('naoAcumula',e.target.checked);renderRes();toast(e.target.checked?'Premiação sem repetir: pódios puxam o próximo colocado':'Premiação acumulativa: o mesmo atleta pode subir em mais de um pódio');};
$('#tblCad').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.edit)editar(b.dataset.edit);
  else if(b.dataset.del){removendo=b.dataset.del;renderCad();}
  else if(b.dataset.delno){removendo=null;renderCad();}
  else if(b.dataset.delok){const id=b.dataset.delok,saiu=getP(id);S.participantes=S.participantes.filter(p=>p.id!==id);
    if(b.dataset.ajustar&&saiu)S.participantes.forEach(p=>{if(p.num>saiu.num)p.num--;});
    delete S.prova.res[id];S.prova.hist=S.prova.hist.filter(x=>x.id!==id);removendo=null;if(editId===id)limparForm();save();renderCad();renderProva();toast(b.dataset.ajustar?'Corredor removido e números ajustados':'Corredor removido');}
});
$('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;filtro=b.dataset.f;$('#copyArea').hidden=true;renderRes();});
$('#btnCopy').onclick=()=>copiar(textoResultado());
$('#btnCopyAll').onclick=()=>copiar(textoPodios());
$('#btnPrintPod').onclick=()=>imprimir('podios');
$('#btnPrintAll').onclick=()=>imprimir('completo');
$('#btnPrintCid').onclick=()=>imprimir('cidade');
$('#btnPrintKit').onclick=()=>imprimir('inscritos');
$('#btnFichas').onclick=()=>imprimir('fichas');
$('#btnFichaBranco').onclick=()=>imprimir('fichaBranco');
$('#btnPrintEq').onclick=()=>imprimir('equipes');
$('#btnLink').onclick=()=>copiar(linkConsulta(),'Link da consulta copiado');
function copiar(txt,ok='Resultado copiado! Cole no WhatsApp'){
  const ta=$('#copyArea');
  const fallback=()=>{ta.value=txt;ta.hidden=false;ta.focus();ta.select();toast('Texto selecionado: copie e cole no WhatsApp');};
  try{navigator.clipboard.writeText(txt).then(()=>toast(ok),fallback);}catch(e){fallback();}
}

$('#cfgTitulo').oninput=e=>mudarCfg('titulo',e.target.value.trim()||'Corrida');
$('#cfgDestaque').oninput=e=>mudarCfg('destaque',e.target.value.trim());
$('#cfgSub').oninput=e=>mudarCfg('sub',e.target.value);
$('#cfgData').onchange=e=>{if(e.target.value)mudarCfg('data',e.target.value);};
$('#cfgCidade').oninput=e=>mudarCfg('cidade',e.target.value.trim());
$('#cfgUf').oninput=e=>mudarCfg('uf',e.target.value.trim().toUpperCase().slice(0,2));
$('#cfgIdade').onchange=e=>{const v=parseInt(e.target.value,10);if(v>0&&v<100)mudarCfg('idadeMin',v);};
$('#cfgPublico').onchange=e=>mudarCfg('publico',e.target.checked);
$('#cfgCor').oninput=e=>mudarCfg('cor',e.target.value);
$('#swatches').addEventListener('click',e=>{const b=e.target.closest('[data-cor]');if(b)mudarCfg('cor',b.dataset.cor);});
$('#cfgLogo').onchange=e=>{carregarFoto(e.target.files[0]);e.target.value='';};
$('#cfgLogoReset').onclick=()=>{mudarCfg('logo',null);toast('Logo original de volta');};
$('#cfgReset').onclick=()=>{$('#cfgConfirm').hidden=false;};
$('#cfgNo').onclick=()=>{$('#cfgConfirm').hidden=true;};
$('#cfgYes').onclick=()=>{$('#cfgConfirm').hidden=true;S.config={...CFG_PADRAO,data:S.config.data,cidade:S.config.cidade,uf:S.config.uf};save();aplicarConfig();renderCfg();toast('Visual restaurado');};
$('#cfgLinkCopy').onclick=()=>copiar(linkConsulta(),'Link da consulta copiado');

aplicarConfig();
limparForm();renderCad();renderProva();

/* ---------- resultado público (sem telefone, nascimento ou CEP) ---------- */
function publico(){
  const c=S.config;
  return {titulo:c.titulo,destaque:c.destaque,cor:c.cor,data:c.data,cidade:c.cidade,uf:c.uf,
    status:!S.prova.largada?'aberta':terminou()?'final':'parcial',naoAc:c.naoAcumula!==false,
    equipes:rankEquipes().map(e=>({nome:e.nome,n:e.n,fin:e.fin})),
    corredores:S.participantes.filter(p=>estado(p)!=='nc').map(p=>{const f=faixaDe(p),e=estado(p),r=S.prova.res[p.id];
      return {n:p.num,nome:p.nome,sx:p.sexo,fx:f?faixaNome(f):'',loc:temCidade()?(local(p)?1:0):null,cid:cidadeDe(p),eq:p.equipe||'',ms:e==='fin'?r.ms:null,dnf:e==='dnf'};})};
}

/* ---------- ponte com a nuvem (js/nuvem.js) ---------- */
function redesenhar(){renderCad();if(tab==='prova')renderProva();if(tab==='resultado')renderRes();if(tab==='config')renderCfg();}

/* ---------- validade do acesso (licença do cliente) ----------
   Só o dono do sistema (ECD) define até quando o cliente usa. 7 dias antes aparece o aviso.
   Depois de vencer, o sistema fica só para consulta: vê, imprime e copia, mas não cadastra nem cronometra. */
let LIC={ate:null,plano:''},souDono=false;
const PERIODOS={'20d':['20 dias',20,'d'],'1m':['1 mês',1,'m'],'3m':['3 meses',3,'m'],'1a':['1 ano',12,'m']};
function somarPeriodo(iso,q,u){const d=new Date(iso+'T12:00:00');if(u==='d')d.setDate(d.getDate()+q);else d.setMonth(d.getMonth()+q);return d.toISOString().slice(0,10);}
function diasAte(iso){return Math.round((new Date(iso+'T12:00:00')-new Date(hojeISO()+'T12:00:00'))/864e5);}
function licEstado(){if(!LIC.ate)return 'livre';const d=diasAte(LIC.ate);return d<0?'vencida':d<=7?'aviso':'ok';}
const somenteLeitura=()=>!souDono&&licEstado()==='vencida';
function pintarLicenca(){
  const e=licEstado(),bar=$('#licBar'),dt=fmtData(LIC.ate),d=LIC.ate?diasAte(LIC.ate):null;
  bar.hidden=!(e==='aviso'||e==='vencida');bar.className='licbar '+e;
  if(e==='aviso')bar.innerHTML=`<b>Seu acesso ao ECD Run vence ${d===0?'hoje':d===1?'amanhã':'em '+d+' dias'} (${dt}).</b> Fale com a ECD Tecnologia para renovar e não ficar sem o sistema no dia da prova.`;
  if(e==='vencida')bar.innerHTML=`<b>Acesso vencido em ${dt}.</b> O sistema está só para consulta: você vê, imprime e copia os resultados, mas não cadastra nem cronometra. Fale com a ECD Tecnologia para renovar.`;
  document.body.classList.toggle('leitura',somenteLeitura());
  $('#cardLic').hidden=!souDono;
  if(souDono){
    $('#licAte').value=LIC.ate||'';
    $('#licInfo').innerHTML=LIC.ate?`Acesso até <b>${dt}</b> · ${e==='vencida'?'<span class="lic-v">vencido</span>':e==='aviso'?`<span class="lic-a">vence em ${d} ${d===1?'dia':'dias'}</span>`:`em dia, faltam ${d} dias`}${LIC.plano?' · último período: '+esc(LIC.plano):''}`:'Sem data de vencimento: acesso livre.';
  }
}
function aplicarLicenca(l){LIC={ate:l?.ate||null,plano:l?.plano||''};pintarLicenca();}
function definirDono(v){souDono=!!v;pintarLicenca();}
function salvarLicenca(l){aplicarLicenca(l);if(window.Nuvem?.salvarLicenca)window.Nuvem.salvarLicenca(LIC);
  toast(l.ate?`Acesso liberado até ${fmtData(l.ate)}`:'Vencimento retirado: acesso livre');}
$('#licPlanos').addEventListener('click',e=>{const b=e.target.closest('[data-per]');if(!b)return;const [nome,q,u]=PERIODOS[b.dataset.per];
  const base=LIC.ate&&diasAte(LIC.ate)>=0?LIC.ate:hojeISO();   // renovação soma a partir do vencimento; se já venceu, a partir de hoje
  salvarLicenca({ate:somarPeriodo(base,q,u),plano:nome});});
$('#licSalvar').onclick=()=>{const v=$('#licAte').value;if(!v)return toast('Escolha a data final');salvarLicenca({ate:v,plano:'data escolhida'});};
$('#licLivre').onclick=()=>salvarLicenca({ate:null,plano:''});
/* Com o acesso vencido, bloqueia tudo que muda dados (a nuvem também recusa pelas regras do Firestore). */
const BLOQ='#btnLargada,#btnUndo,#btnEnd,#btnNew,#formCheg,#formCad,#tblCad button,#grid [data-fim],#grid [data-dnf],#naoAc,#tab-config input,#tab-config button,#tab-config select,#tab-config textarea';
['click','submit','change','keydown'].forEach(ev=>document.addEventListener(ev,e=>{
  if(!somenteLeitura()||!e.target.closest)return;
  if(e.target.closest('#cardLic,#cardEquipe,#ctSair,#cfgLinkCopy'))return;
  if(!e.target.closest(BLOQ))return;
  if(ev==='keydown'&&e.key!=='Enter')return;
  e.preventDefault();e.stopImmediatePropagation();toast('Acesso vencido: só consulta. Fale com a ECD Tecnologia para renovar.');
},true));

window.App={
  estado:()=>S,novoId,toast,save,redesenhar,CFG_PADRAO,publico,aplicarLicenca,definirDono,licenca:()=>LIC,
  aplicarParts(lista){
    S.participantes=lista.map(d=>({id:d.id,num:d.num,nome:d.nome,sexo:d.sexo||'',nasc:d.nasc||'',mora:d.mora||'',cidade:d.cidade||'',equipe:d.equipe||'',tel:d.tel||''}));
    const res={};lista.forEach(d=>{if(d.res)res[d.id]={...d.res};});S.prova.res=res;
    if(editId&&!getP(editId))limparForm();
    if(removendo&&!getP(removendo))removendo=null;
    redesenhar();
  },
  aplicarStatus(status,largada){S.prova.status=status||'aberta';S.prova.largada=largada||null;redesenhar();},
  aplicarCfg(config){S.config={...CFG_PADRAO,...(config||{})};aplicarConfig();redesenhar();}
};
window.dispatchEvent(new Event('app-pronto'));
requestAnimationFrame(loop);
setInterval(()=>{if(tab==='resultado'&&contagem().run)renderRes();},2000);

/* ---------- app instalável (PWA) ---------- */
if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').then(r=>{r.update();setInterval(()=>r.update(),30*60*1000);}).catch(()=>{}));
  /* Quando sai versão nova, recarrega sozinho (o cliente não precisa fechar o app) */
  let recarregou=false;const tinhaSW=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tinhaSW&&!recarregou){recarregou=true;location.reload();}});
}
