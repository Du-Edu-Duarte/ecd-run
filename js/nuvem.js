/* Login + sincronização na nuvem (Firebase Authentication + Cloud Firestore).
   - Só entra quem tem o e-mail liberado na coleção "acessos" (ou o dono do sistema).
   - Corredores, tempos, largada e configurações ficam no Firestore e aparecem ao vivo em todos os aparelhos.
   - O resultado público (sem telefone, nascimento e CEP) vai para eventos/<EVENTO>/publico/resultado,
     que é o que a página consulta.html lê.
   - Sem o Firebase configurado, roda em MODO LOCAL (só neste aparelho), para testar e demonstrar. */
import {firebaseConfig,EVENTO,DONO} from './firebase-config.js?v=11';

const FB='https://www.gstatic.com/firebasejs/10.14.1/';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const App=window.App;
const VIEWS=['vCarregando','vLogin','vCriar','vVerificar','vBloqueado','vErro'];
const dono=DONO.toLowerCase();
export const LOCAL_KEY='ecd-run-local';

function tela(v){$('#auth').hidden=false;$('#appRoot').hidden=true;VIEWS.forEach(x=>$('#'+x).hidden=x!==v);}
function erroFatal(msg){$('#eMsg').textContent=msg;tela('vErro');}

let A,F,auth,db;           // módulos e instâncias do Firebase
let dentro=false,papelAtual=null;
let unsubs=[],pronto={parts:false,estado:false},servidor=false,pend={parts:false,estado:false},erroSync=false;
let R={parts:new Map(),prova:'',cfg:'',pub:''};   // último estado conhecido da nuvem
let cfgTimer=null,pubTimer=null;

const partsCol=()=>F.collection(db,'eventos',EVENTO,'participantes');
const estCol=()=>F.collection(db,'eventos',EVENTO,'estado');
const docDe=(p,r)=>({num:p.num,nome:p.nome,sexo:p.sexo||'',nasc:p.nasc||'',mora:p.mora||'',cidade:p.cidade||'',equipe:p.equipe||'',tel:p.tel||'',
  res:r?{ms:r.ms??null,dnf:!!r.dnf,...(r.nc?{nc:true}:{})}:null});
const provaJson=pr=>JSON.stringify({status:pr.status||'aberta',largada:pr.largada||null});
const cfgJson=c=>JSON.stringify({...App.CFG_PADRAO,...(c||{})});

/* ---------- início ---------- */
main();
async function main(){
  if(!firebaseConfig.apiKey||firebaseConfig.apiKey.startsWith('COLE')){modoLocal();return;}
  try{
    let app;
    [app,A,F]=await Promise.all([import(FB+'firebase-app.js'),import(FB+'firebase-auth.js'),import(FB+'firebase-firestore.js')]);
    const fb=app.initializeApp(firebaseConfig);
    auth=A.getAuth(fb);auth.languageCode='pt-BR';
    try{db=F.initializeFirestore(fb,{localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})});}
    catch(e){db=F.getFirestore(fb);}
  }catch(e){
    console.error(e);
    erroFatal('Não consegui conectar. Verifique a internet e abra o app de novo.');return;
  }
  window.Nuvem={salvar,salvarLicenca};
  ligarTelas();
  A.onAuthStateChanged(auth,rotear);
  window.addEventListener('online',pintarSync);window.addEventListener('offline',pintarSync);
}

/* ---------- modo local (sem Firebase): tudo fica neste aparelho ---------- */
function modoLocal(){
  let L=null;try{L=JSON.parse(localStorage.getItem(LOCAL_KEY));}catch(e){}
  window.Nuvem={salvar(S){try{localStorage.setItem(LOCAL_KEY,JSON.stringify({participantes:S.participantes,prova:{status:S.prova.status,largada:S.prova.largada,res:S.prova.res},config:S.config,licenca:App.licenca(),publico:App.publico()}));}catch(e){}},salvarLicenca(){window.Nuvem.salvar(App.estado());}};
  if(L){
    App.aplicarCfg(L.config);
    App.aplicarParts((L.participantes||[]).map(p=>({...p,res:L.prova?.res?.[p.id]||null})));
    App.aplicarStatus(L.prova?.status,L.prova?.largada);
    App.aplicarLicenca(L.licenca);
  }
  App.definirDono(true);   // modo local é para testar: mostra o quadro de validade
  $('#ctNome').textContent='Modo local';$('#ctEmail').textContent='dados só neste aparelho';$('#ctPapel').textContent='sem login';
  $('#ctSair').hidden=true;
  const s=$('#sync');s.textContent='Modo local · sem nuvem';s.className='pill sync off';
  $('#auth').hidden=true;$('#appRoot').hidden=false;dentro=true;
}

/* ---------- login ---------- */
const MSG={
  'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'E-mail ou senha incorretos.','auth/user-not-found':'E-mail ou senha incorretos.',
  'auth/invalid-email':'Digite um e-mail válido.','auth/missing-password':'Digite a senha.','auth/weak-password':'A senha precisa ter pelo menos 6 caracteres.',
  'auth/email-already-in-use':'Já existe uma conta com esse e-mail. Use "Já tenho conta".','auth/too-many-requests':'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/network-request-failed':'Sem internet. Conecte e tente de novo.'
};
const msgErro=e=>MSG[e?.code]||'Não deu certo. Tente de novo.';

async function consultarAcesso(user){   // 'admin' | 'equipe' | null (sem acesso) | undefined (não deu para conferir)
  const email=user.email.toLowerCase();
  if(email===dono)return 'admin';
  try{const s=await F.getDoc(F.doc(db,'acessos',email));return s.exists()?(s.data().papel==='admin'?'admin':'equipe'):null;}
  catch(e){return e?.code==='permission-denied'?null:undefined;}
}
async function rotear(user){
  sairDoApp();
  if(!user){tela('vLogin');return;}
  if(!user.emailVerified){$('#vEmail').textContent=user.email;$('#vErr').textContent='';tela('vVerificar');return;}
  const ck='ecd-run-papel:'+user.uid,guardado=user.email.toLowerCase()===dono?'admin':localStorage.getItem(ck);
  if(guardado){   // já entrou antes neste aparelho: abre na hora (funciona sem internet) e confere por trás
    entrar(user,guardado);
    consultarAcesso(user).then(p=>{
      if(auth.currentUser!==user||p===undefined)return;
      if(p===null){localStorage.removeItem(ck);bloquear(user);}
      else if(p!==papelAtual){localStorage.setItem(ck,p);sairDoApp();entrar(user,p);}
    });
    return;
  }
  tela('vCarregando');
  const p=await consultarAcesso(user);
  if(auth.currentUser!==user)return;
  if(!p){bloquear(user);return;}
  localStorage.setItem(ck,p);entrar(user,p);
}
function bloquear(user){sairDoApp();$('#bEmail').textContent=user.email;tela('vBloqueado');}

function entrar(user,papel){
  if(dentro)return;dentro=true;papelAtual=papel;
  $('#ctNome').textContent=user.displayName||user.email;$('#ctEmail').textContent=user.email;
  $('#ctPapel').textContent=papel==='admin'?'Administrador':'Equipe';
  $('#cardEquipe').hidden=papel!=='admin';
  $('#auth').hidden=true;$('#appRoot').hidden=false;
  App.definirDono(user.email.toLowerCase()===dono);
  iniciarSync();if(papel==='admin')ouvirEquipe(user);
  unsubs.push(F.onSnapshot(F.doc(db,'licenca','atual'),s=>App.aplicarLicenca(s.exists()?s.data():null),e=>console.error(e)));
}
function sairDoApp(){
  unsubs.forEach(u=>{try{u();}catch(e){}});unsubs=[];
  clearTimeout(cfgTimer);cfgTimer=null;clearTimeout(pubTimer);pubTimer=null;
  dentro=false;papelAtual=null;pronto={parts:false,estado:false};servidor=false;pend={parts:false,estado:false};erroSync=false;
}

function ligarTelas(){
  $('#vLogin').addEventListener('submit',async e=>{
    e.preventDefault();$('#lErr').textContent='';
    try{await A.signInWithEmailAndPassword(auth,$('#lEmail').value.trim(),$('#lSenha').value);$('#lSenha').value='';}
    catch(err){$('#lErr').textContent=msgErro(err);}
  });
  $('#lCriar').onclick=()=>{$('#rEmail').value=$('#lEmail').value;tela('vCriar');};
  $('#rVoltar').onclick=()=>tela('vLogin');
  $('#lEsqueci').onclick=async()=>{
    const email=$('#lEmail').value.trim();
    if(!email){$('#lErr').textContent='Digite seu e-mail acima e toque de novo em "Esqueci a senha".';return;}
    try{await A.sendPasswordResetEmail(auth,email);$('#lErr').textContent='Enviamos um link para trocar a senha. Olhe seu e-mail.';}
    catch(err){$('#lErr').textContent=msgErro(err);}
  };
  $('#vCriar').addEventListener('submit',async e=>{
    e.preventDefault();
    const nome=$('#rNome').value.trim().replace(/\s+/g,' '),setor=$('#rSetor').value.trim(),email=$('#rEmail').value.trim().toLowerCase(),senha=$('#rSenha').value;
    if(nome.length<3){$('#rErr').textContent='Digite seu nome completo.';return;}
    if(!setor){$('#rErr').textContent='Digite seu setor ou função.';return;}
    $('#rErr').textContent='';
    try{
      const cred=await A.createUserWithEmailAndPassword(auth,email,senha);
      await A.updateProfile(cred.user,{displayName:nome}).catch(()=>{});
      F.setDoc(F.doc(db,'usuarios',cred.user.uid),{nome,setor,email,criadoEm:F.serverTimestamp()}).catch(()=>{});
      await A.sendEmailVerification(cred.user);
      $('#rSenha').value='';
    }catch(err){$('#rErr').textContent=msgErro(err);}
  });
  $('#vJa').onclick=async()=>{
    const u=auth.currentUser;if(!u)return;
    try{await u.reload();
      if(!u.emailVerified){$('#vErr').textContent='Ainda não confirmado. Abra o e-mail e toque no link.';return;}
      await u.getIdToken(true);rotear(u);
    }catch(err){$('#vErr').textContent=msgErro(err);}
  };
  $('#vReenviar').onclick=async()=>{
    try{await A.sendEmailVerification(auth.currentUser);$('#vErr').textContent='E-mail reenviado.';}
    catch(err){$('#vErr').textContent=msgErro(err);}
  };
  $('#bTentar').onclick=async()=>{const u=auth.currentUser;if(!u)return;try{await u.getIdToken(true);}catch(e){}rotear(u);};
  ['#vSair','#bSair','#ctSair'].forEach(s=>$(s).onclick=()=>A.signOut(auth));
}

/* ---------- sincronização ---------- */
function iniciarSync(){
  unsubs.push(F.onSnapshot(partsCol(),{includeMetadataChanges:true},snap=>{
    const m=new Map(),lista=[];
    snap.forEach(d=>{const x=docDe(d.data(),d.data().res);m.set(d.id,JSON.stringify(x));lista.push({id:d.id,...x});});
    let mudou=!pronto.parts||m.size!==R.parts.size;
    if(!mudou)for(const [id,j] of m)if(R.parts.get(id)!==j){mudou=true;break;}
    R.parts=m;pronto.parts=true;pend.parts=snap.metadata.hasPendingWrites;
    if(!snap.metadata.fromCache)servidor=true;
    if(mudou)App.aplicarParts(lista);
    pintarSync();
  },falha));
  unsubs.push(F.onSnapshot(estCol(),{includeMetadataChanges:true},snap=>{
    let pr={status:'aberta',largada:null},cfg=null;
    snap.forEach(d=>{if(d.id==='prova')pr=d.data();if(d.id==='config')cfg=d.data();});
    const pj=provaJson(pr),cj=cfgJson(cfg),primeira=!pronto.estado;
    if(!cfgTimer&&(primeira||cj!==R.cfg)){R.cfg=cj;App.aplicarCfg(cfg);}   // se estou digitando uma configuração, não sobrescreve
    if(primeira||pj!==R.prova){R.prova=pj;App.aplicarStatus(pr.status,pr.largada);}
    pronto.estado=true;pend.estado=snap.metadata.hasPendingWrites;
    if(!snap.metadata.fromCache)servidor=true;
    pintarSync();
  },falha));
}
function falha(e){
  console.error(e);erroSync=true;pintarSync();
  App.toast(e?.code==='permission-denied'?'Sem permissão para salvar. Saia e entre de novo.':'Erro ao sincronizar');
}
function pintarSync(){
  const el=$('#sync');let txt='Sincronizado',cls='ok';
  if(erroSync){txt='Erro ao sincronizar';cls='err';}
  else if(!navigator.onLine){txt='Sem internet · salvo no aparelho';cls='off';}
  else if(pend.parts||pend.estado){txt='Enviando…';cls='off';}
  else if(!servidor){txt='Conectando';cls='';}
  el.textContent=txt;el.className='pill sync '+cls;
}

/* Chamado pelo app a cada mudança: envia para a nuvem só o que mudou. */
function salvar(S){
  if(!dentro||!pronto.parts||!pronto.estado)return;
  const ops=[],atual=new Map();
  S.participantes.forEach(p=>{
    const id=String(p.id),d=docDe(p,S.prova.res[p.id]),j=JSON.stringify(d);atual.set(id,j);
    if(R.parts.get(id)!==j)ops.push(b=>b.set(F.doc(partsCol(),id),d));
  });
  R.parts.forEach((_,id)=>{if(!atual.has(id))ops.push(b=>b.delete(F.doc(partsCol(),id)));});
  R.parts=atual;
  const pj=provaJson(S.prova);
  if(pj!==R.prova){R.prova=pj;const d=JSON.parse(pj);ops.push(b=>b.set(F.doc(estCol(),'prova'),d));}
  for(let i=0;i<ops.length;i+=400){const b=F.writeBatch(db);ops.slice(i,i+400).forEach(f=>f(b));b.commit().catch(falha);}
  if(cfgJson(S.config)!==R.cfg){   // configurações: espera parar de digitar
    clearTimeout(cfgTimer);
    cfgTimer=setTimeout(()=>{cfgTimer=null;const c={...App.estado().config};R.cfg=cfgJson(c);F.setDoc(F.doc(estCol(),'config'),c).catch(falha);},600);
  }
  publicar();
}
/* Resultado público: só nome, número, categoria e tempo. Atualiza no máximo a cada 1,5 s. */
function publicar(){
  clearTimeout(pubTimer);
  pubTimer=setTimeout(()=>{
    pubTimer=null;
    const S=App.estado(),pub=S.config.publico===false?{oculto:true,titulo:S.config.titulo}:App.publico(),j=JSON.stringify(pub);
    if(j===R.pub)return;R.pub=j;
    F.setDoc(F.doc(db,'eventos',EVENTO,'publico','resultado'),{...pub,atualizadoEm:F.serverTimestamp()}).catch(e=>console.error(e));
  },1500);
}

/* ---------- equipe (só administrador) ---------- */
function ouvirEquipe(user){
  const eu=user.email.toLowerCase();
  unsubs.push(F.onSnapshot(F.collection(db,'acessos'),snap=>{
    const ls=[];snap.forEach(d=>ls.push({email:d.id,papel:d.data().papel==='admin'?'admin':'equipe'}));
    ls.sort((a,b)=>a.email.localeCompare(b.email));
    $('#tblEquipe').innerHTML=`<thead><tr><th>E-mail</th><th>Permissão</th><th></th></tr></thead><tbody>${
      ls.length?ls.map(a=>`<tr><td><b>${esc(a.email)}</b></td><td class="muted">${a.papel==='admin'?'Administrador':'Equipe'}</td><td><div class="rowact">${
        a.email===eu?'<span class="muted">você</span>':`<button type="button" class="btn sm ghost" data-tirar="${esc(a.email)}">Remover</button>`}</div></td></tr>`).join('')
      :'<tr><td colspan="3" class="muted" style="padding:16px;text-align:center">Ninguém liberado ainda.</td></tr>'}</tbody>`;
  },e=>console.error(e)));
  $('#formEquipe').onsubmit=async e=>{
    e.preventDefault();
    const email=$('#eqEmail').value.trim().toLowerCase(),papel=document.querySelector('input[name=eqPapel]:checked').value;
    if(!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)){$('#eqErr').textContent='Digite um e-mail válido.';return;}
    $('#eqErr').textContent='';
    try{await F.setDoc(F.doc(db,'acessos',email),{papel,liberadoPor:eu,em:F.serverTimestamp()});$('#eqEmail').value='';App.toast('Acesso liberado para '+email);}
    catch(err){$('#eqErr').textContent='Não consegui liberar. Verifique a internet.';}
  };
  $('#tblEquipe').onclick=e=>{
    const b=e.target.closest('[data-tirar]');if(!b)return;
    F.deleteDoc(F.doc(db,'acessos',b.dataset.tirar)).then(()=>App.toast('Acesso removido')).catch(()=>App.toast('Não consegui remover'));
  };
}

/* ---------- validade do acesso (só o dono grava; as regras do Firestore conferem) ---------- */
function salvarLicenca(l){
  const ateTs=l.ate?F.Timestamp.fromDate(new Date(l.ate+'T23:59:59-03:00')):null;
  F.setDoc(F.doc(db,'licenca','atual'),{ate:l.ate||null,ateTs,plano:l.plano||'',por:dono,em:F.serverTimestamp()})
    .catch(e=>{console.error(e);App.toast('Não consegui salvar a validade. Verifique a internet.');});
}
