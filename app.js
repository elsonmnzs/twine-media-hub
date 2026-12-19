(() => {
  const cfg = window.TWINE_MEDIA_CONFIG || {};
  const $ = id => document.getElementById(id);
  const allowed = {
    image:['image/jpeg','image/png','image/gif','image/webp'],
    audio:['audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/x-m4a'],
    video:['video/mp4','video/webm']
  };
  const state = {client:null,files:[],assets:[],filter:'all',isAdmin:false};
  let toastTimer;
  const notify = message => {
    const el=$('toast'); el.textContent=message; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),3500);
  };
  const status = (message,kind='') => {
    const el=$('statusNotice'); el.textContent=message; el.className=`notice ${kind}`; el.hidden=!message;
  };
  const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const categoryFor = file => Object.keys(allowed).find(k=>allowed[k].includes(file.type))||null;
  const size = bytes => bytes<1024?`${bytes} B`:bytes<1048576?`${(bytes/1024).toFixed(0)} KB`:`${(bytes/1048576).toFixed(1)} MB`;
  const date = value => new Intl.DateTimeFormat('pt-BR',{dateStyle:'short'}).format(new Date(value));
  const publicUrl = path => state.client.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
  function setFiles(list) {
    const files=Array.from(list||[]), accepted=[], errors=[];
    for(const f of files) {
      if(!categoryFor(f)) errors.push(`${f.name}: formato não permitido`);
      else if(f.size>Number(cfg.maxFileSizeMB||50)*1048576) errors.push(`${f.name}: excede ${cfg.maxFileSizeMB||50} MB`);
      else accepted.push(f);
    }
    if(accepted.length>Number(cfg.maxFilesPerUpload||5)) errors.push(`Selecione no máximo ${cfg.maxFilesPerUpload||5} arquivos.`);
    state.files=accepted.slice(0,Number(cfg.maxFilesPerUpload||5));
    $('selectedFiles').textContent=state.files.length?state.files.map(f=>`${f.name} (${size(f.size)})`).join(' · '):'Nenhum arquivo selecionado.';
    $('uploadButton').disabled=!state.client||!state.files.length;
    $('dropzone').classList.toggle('has-files',state.files.length>0);
    if(errors.length) notify(errors.join(' | '));
  }
  function updateAdminUI(session) {
    const user=session?.user;
    state.isAdmin=!!user && user.id===cfg.adminUserId;
    $('adminLoginForm').hidden=state.isAdmin;
    $('adminLoggedIn').hidden=!state.isAdmin;
    $('adminState').textContent=state.isAdmin?'Administrador autenticado':'Não autenticado';
    $('adminState').classList.toggle('is-admin',state.isAdmin);
    $('adminEmailLabel').textContent=state.isAdmin?(user.email||'Administrador'):'';
    renderAssets();
  }
  function renderAssets() {
    const q=$('searchInput').value.trim().toLocaleLowerCase('pt-BR');
    const items=state.assets.filter(x=>(state.filter==='all'||x.category===state.filter)&&[x.title,x.author,x.original_name].join(' ').toLocaleLowerCase('pt-BR').includes(q));
    $('assetCount').textContent=state.assets.length;
    if(!items.length) {
      $('assetGrid').innerHTML=`<div class="empty-state"><strong>${state.assets.length?'Nenhuma mídia encontrada':'Ainda não há mídias no acervo'}</strong><p>${state.assets.length?'Experimente outro termo ou filtro.':'Compartilhe o primeiro recurso com a turma.'}</p></div>`;
      return;
    }
    $('assetGrid').innerHTML=items.map(item=>{
      const url=publicUrl(item.object_path);
      let preview='<span class="file-symbol">▧</span>';
      if(item.category==='image') preview=`<img src="${esc(url)}" alt="${esc(item.title)}" loading="lazy">`;
      if(item.category==='audio') preview=`<audio controls preload="none" src="${esc(url)}"></audio>`;
      if(item.category==='video') preview=`<video controls preload="none" src="${esc(url)}"></video>`;
      const label=({image:'IMAGEM',audio:'ÁUDIO',video:'VÍDEO'})[item.category]||'MÍDIA';
      return `<article class="asset-card"><div class="asset-preview">${preview}</div><div class="asset-info"><span class="asset-type">${label}</span><h3>${esc(item.title)}</h3><div class="asset-meta"><span>${esc(item.author||'Envio sem identificação')}</span><span>${size(item.size_bytes)}</span></div><div class="asset-meta"><span>${esc(item.original_name)}</span><span>${date(item.created_at)}</span></div><div class="asset-actions"><button type="button" data-copy="${esc(url)}">Copiar link</button><button type="button" data-open="${esc(url)}">Abrir arquivo ↗</button>${state.isAdmin?`<button type="button" class="delete-button" data-delete="${esc(item.id)}" data-path="${esc(item.object_path)}" data-name="${esc(item.title||item.original_name)}">Excluir</button>`:''}</div></div></article>`;
    }).join('');
  }
  async function loadAssets() {
    if(!state.client)return;
    const {data,error}=await state.client.from(cfg.table||'media_assets').select('*').order('created_at',{ascending:false}).limit(300);
    if(error){status(`Não foi possível carregar o catálogo: ${error.message}`,'notice-warn');return;}
    state.assets=data||[];renderAssets();
  }
  async function uploadFiles(event) {
    event.preventDefault(); if(!state.client||!state.files.length)return;
    const author=$('authorInput').value.trim()||'Envio sem identificação';
    const suppliedTitle=$('titleInput').value.trim();
    const button=$('uploadButton');button.disabled=true;button.textContent='Enviando…';
    $('progressWrap').hidden=false;let completed=0,succeeded=0,failed=0;const files=[...state.files];
    for(const file of files) {
      const category=categoryFor(file),title=suppliedTitle||file.name.replace(/\.[^.]+$/,'')||file.name;
      const safe=file.name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
      const path=`${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}-${safe}`;
      $('progressText').textContent=`Enviando ${file.name}`;
      try {
        const {error:upErr}=await state.client.storage.from(cfg.bucket).upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
        if(upErr)throw upErr;
        const {error:rowErr}=await state.client.from(cfg.table||'media_assets').insert({title,author,category,original_name:file.name,object_path:path,mime_type:file.type,size_bytes:file.size});
        if(rowErr){await state.client.storage.from(cfg.bucket).remove([path]);throw rowErr;}
        succeeded++;
      } catch(err){failed++;console.error(err);notify(`Falha em ${file.name}: ${err.message||'erro desconhecido'}`);}
      completed++;const pct=Math.round(completed/files.length*100);
      $('progressBar').style.width=`${pct}%`;$('progressPercent').textContent=`${pct}%`;
    }
    state.files=[];$('fileInput').value='';$('selectedFiles').textContent='Nenhum arquivo selecionado.';$('dropzone').classList.remove('has-files');
    $('authorInput').value='';$('titleInput').value='';button.textContent='Enviar arquivos ↗';
    $('progressText').textContent=`Concluído: ${succeeded} enviado(s), ${failed} falhou(ram)`;
    if(succeeded)notify(`${succeeded} arquivo(s) enviado(s) com sucesso.`);
    await loadAssets();setTimeout(()=>$('progressWrap').hidden=true,1800);button.disabled=true;
  }
  async function login(event) {
    event.preventDefault();
    const button=$('adminLoginButton');button.disabled=true;button.textContent='Verificando…';
    try {
      const {data,error}=await state.client.auth.signInWithPassword({email:$('adminEmail').value.trim(),password:$('adminPassword').value});
      if(error)throw error;
      if(data.user?.id!==cfg.adminUserId){await state.client.auth.signOut();throw new Error('Esta conta não está autorizada como administradora.');}
      $('adminPassword').value='';updateAdminUI(data.session);notify('Acesso administrativo autorizado.');
    } catch(err){notify(`Não foi possível entrar: ${err.message}`);}
    finally{button.disabled=false;button.textContent='Entrar como administrador';}
  }
  async function deleteAsset(id,path,name) {
    if(!state.isAdmin){notify('Entre como administrador para excluir.');return;}
    if(!window.confirm(`Tem certeza de que deseja excluir "${name}"? Esta ação não pode ser desfeita.`))return;
    try {
      const {error:storageError}=await state.client.storage.from(cfg.bucket).remove([path]);
      if(storageError)throw storageError;
      const {error:rowError}=await state.client.from(cfg.table||'media_assets').delete().eq('id',id);
      if(rowError)throw rowError;
      notify('Mídia excluída do acervo.');await loadAssets();
    } catch(err){notify(`Não foi possível excluir: ${err.message}`);}
  }
  function init() {
    const configured=cfg.supabaseUrl&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.includes('COLE_A_')&&window.supabase?.createClient;
    $('setupNotice').hidden=!!configured;
    if(!configured){$('uploadButton').disabled=true;return;}
    state.client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
    state.client.auth.getSession().then(({data})=>updateAdminUI(data.session));
    state.client.auth.onAuthStateChange((_event,session)=>updateAdminUI(session));
    loadAssets();
    $('fileInput').addEventListener('change',e=>setFiles(e.target.files));
    $('uploadForm').addEventListener('submit',uploadFiles);
    $('adminLoginForm').addEventListener('submit',login);
    $('adminLogoutButton').addEventListener('click',async()=>{await state.client.auth.signOut();notify('Você saiu da área administrativa.');});
    $('searchInput').addEventListener('input',renderAssets);
    document.querySelectorAll('.filter-button').forEach(btn=>btn.addEventListener('click',()=>{
      document.querySelectorAll('.filter-button').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');state.filter=btn.dataset.filter;renderAssets();
    }));
    const dz=$('dropzone');
    ['dragenter','dragover'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();dz.classList.add('dragover');}));
    ['dragleave','drop'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();dz.classList.remove('dragover');}));
    dz.addEventListener('drop',e=>setFiles(e.dataTransfer.files));
    $('assetGrid').addEventListener('click',async e=>{
      const copy=e.target.closest('[data-copy]'),open=e.target.closest('[data-open]'),del=e.target.closest('[data-delete]');
      if(copy){try{await navigator.clipboard.writeText(copy.dataset.copy);notify('Link copiado!');}catch{notify('Não foi possível copiar automaticamente.');}}
      if(open)window.open(open.dataset.open,'_blank','noopener,noreferrer');
      if(del)await deleteAsset(del.dataset.delete,del.dataset.path,del.dataset.name);
    });
  }
  document.addEventListener('DOMContentLoaded',init);
})();