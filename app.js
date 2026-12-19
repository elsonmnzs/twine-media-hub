(() => {
  const cfg = window.TWINE_MEDIA_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const allowed = {
    image: ['image/jpeg','image/png','image/gif','image/webp'],
    audio: ['audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/x-m4a'],
    video: ['video/mp4','video/webm']
  };
  const state = { client: null, files: [], assets: [], filter: 'all', admin: false, adminUser: null };
  let toastTimer;

  function notify(message) {
    const el = $('toast'); el.textContent = message; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }
  function status(message, kind = '') {
    const el = $('statusNotice'); el.textContent = message; el.className = `notice ${kind}`; el.hidden = !message;
  }
  function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function categoryFor(file) {
    return Object.keys(allowed).find((key) => allowed[key].includes(file.type)) || null;
  }
  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes/1024).toFixed(0)} KB`;
    return `${(bytes/1048576).toFixed(1)} MB`;
  }
  function formatDate(value) {
    return new Intl.DateTimeFormat('pt-BR', {dateStyle:'short'}).format(new Date(value));
  }
  function publicUrl(path) {
    return state.client.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
  }
  function isConfigured() {
    return cfg.supabaseUrl && cfg.supabaseAnonKey &&
      !cfg.supabaseUrl.includes('COLE_A_') && !cfg.supabaseAnonKey.includes('COLE_A_') &&
      window.supabase?.createClient;
  }
  function setFiles(fileList) {
    const files = Array.from(fileList || []);
    const accepted = [];
    const errors = [];
    for (const file of files) {
      if (!categoryFor(file)) errors.push(`${file.name}: formato não permitido`);
      else if (file.size > (Number(cfg.maxFileSizeMB || 25) * 1048576)) errors.push(`${file.name}: excede ${cfg.maxFileSizeMB || 25} MB`);
      else accepted.push(file);
    }
    if (accepted.length > Number(cfg.maxFilesPerUpload || 5)) errors.push(`Selecione no máximo ${cfg.maxFilesPerUpload || 5} arquivos por envio.`);
    state.files = accepted.slice(0, Number(cfg.maxFilesPerUpload || 5));
    $('selectedFiles').textContent = state.files.length ? state.files.map(f => `${f.name} (${formatSize(f.size)})`).join(' · ') : 'Nenhum arquivo selecionado.';
    $('uploadButton').disabled = !state.client || !state.files.length;
    if (errors.length) notify(errors.join(' | '));
  }
  function renderAssets() {
    const q = $('searchInput').value.trim().toLocaleLowerCase('pt-BR');
    const items = state.assets.filter(item => {
      const matchType = state.filter === 'all' || item.category === state.filter;
      const matchText = [item.title,item.author,item.original_name].join(' ').toLocaleLowerCase('pt-BR').includes(q);
      return matchType && matchText;
    });
    $('assetCount').textContent = state.assets.length;
    if (!items.length) {
      $('assetGrid').innerHTML = `<div class="empty-state"><span>▧</span><strong>${state.assets.length ? 'Nenhuma mídia encontrada' : 'Ainda não há mídias no acervo'}</strong><p>${state.assets.length ? 'Experimente outro termo ou filtro.' : 'Seja a primeira pessoa a compartilhar um recurso com a turma.'}</p></div>`;
      return;
    }
    $('assetGrid').innerHTML = items.map(item => {
      const url = publicUrl(item.object_path);
      let preview = '<span class="file-symbol">▧</span>';
      if (item.category === 'image') preview = `<img src="${escapeHtml(url)}" alt="${escapeHtml(item.title)}" loading="lazy">`;
      if (item.category === 'audio') preview = `<audio controls preload="none" src="${escapeHtml(url)}"></audio>`;
      if (item.category === 'video') preview = `<video controls preload="none" src="${escapeHtml(url)}"></video>`;
      const label = ({image:'IMAGEM',audio:'ÁUDIO',video:'VÍDEO'})[item.category] || 'MÍDIA';
      return `<article class="asset-card">
        <div class="asset-preview">${preview}</div>
        <div class="asset-info"><span class="asset-type">${label}</span>
          <h3 title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</h3>
          <div class="asset-meta"><span>${escapeHtml(item.author || 'Envio sem identificação')}</span><span>${formatSize(item.size_bytes)}</span></div>
          <div class="asset-meta"><span>${escapeHtml(item.original_name)}</span><span>${formatDate(item.created_at)}</span></div>
          <div class="asset-actions"><button type="button" data-copy="${escapeHtml(url)}">Copiar link</button><button type="button" data-open="${escapeHtml(url)}">Abrir arquivo ↗</button>${state.admin ? `<button type="button" data-delete="${escapeHtml(item.id)}" class="admin-delete">Excluir mídia</button>` : ``}</div>
        </div>
      </article>`;
    }).join('');
  }
  async function loadAssets() {
    if (!state.client) return;
    const { data, error } = await state.client.from(cfg.table || 'media_assets').select('*').order('created_at', {ascending:false}).limit(300);
    if (error) { status(`Não foi possível carregar o catálogo: ${error.message}`, 'notice-warn'); return; }
    state.assets = data || []; renderAssets();
  }
  async function uploadFiles(event) {
    event.preventDefault();
    if (!state.client || !state.files.length) return;
    // Os campos são opcionais. Valores automáticos preservam a compatibilidade
    // com colunas do banco que exigem title e author.
    const author = $('authorInput').value.trim() || 'Envio sem identificação';
    const suppliedTitle = $('titleInput').value.trim();
    const button = $('uploadButton'); button.disabled = true; button.textContent = 'Enviando…';
    $('progressWrap').hidden = false;
    let completed = 0;
    let succeeded = 0;
    let failed = 0;
    const total = state.files.length;
    for (const file of state.files) {
      const category = categoryFor(file);
      const title = suppliedTitle || file.name.replace(/\.[^.]+$/, '') || file.name;
      const safeName = file.name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
      const objectPath = `${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}-${safeName}`;
      $('progressText').textContent = `Enviando ${file.name}`;
      try {
        const { error: uploadError } = await state.client.storage.from(cfg.bucket).upload(objectPath, file, {contentType:file.type, upsert:false, cacheControl:'3600'});
        if (uploadError) throw uploadError;
        const { error: rowError } = await state.client.from(cfg.table || 'media_assets').insert({
          title, author, category, original_name:file.name, object_path:objectPath, mime_type:file.type, size_bytes:file.size
        });
        if (rowError) {
          await state.client.storage.from(cfg.bucket).remove([objectPath]);
          throw rowError;
        }
        succeeded++;
      } catch (err) {
        failed++;
        console.error(err); notify(`Falha em ${file.name}: ${err.message || 'erro desconhecido'}`);
      }
      completed++;
      const percent = Math.round(completed / total * 100);
      $('progressBar').style.width = `${percent}%`; $('progressPercent').textContent = `${percent}%`;
    }
    state.files = []; $('fileInput').value = ''; $('selectedFiles').textContent = 'Nenhum arquivo selecionado.';
    $('authorInput').value = ''; $('titleInput').value = '';
    button.textContent = 'Enviar arquivos ↗';
    $('progressText').textContent = failed ? `Concluído: ${succeeded} enviado(s), ${failed} falhou(ram)` : 'Processo concluído';
    if (succeeded) notify(`${succeeded} arquivo(s) enviado(s) com sucesso${failed ? `; ${failed} falha(s)` : ''}.`);
    await loadAssets();
    setTimeout(() => { $('progressWrap').hidden = true; $('progressBar').style.width = '0'; }, 1800);
    button.disabled = true;
  }
  function updateAdminUI() {
    const logged = Boolean(state.admin && state.adminUser);
    $('adminLoginForm').hidden = logged;
    $('adminLoggedIn').hidden = !logged;
    $('adminEmailLabel').textContent = logged ? (state.adminUser.email || 'Administrador') : '';
    $('adminState').textContent = logged ? 'Acesso administrativo ativo. Os botões de exclusão estão disponíveis na biblioteca.' : 'Entre com a conta administrativa para habilitar a exclusão de mídias.';
    renderAssets();
  }
  async function loginAdmin(event) {
    event.preventDefault();
    const email = $('adminEmail').value.trim();
    const password = $('adminPassword').value;
    $('adminLoginButton').disabled = true;
    $('adminLoginButton').textContent = 'Verificando…';
    try {
      const { data, error } = await state.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const user = data.user;
      if (!user || !cfg.adminUserId || user.id !== cfg.adminUserId) {
        await state.client.auth.signOut();
        throw new Error('Esta conta não está autorizada como administradora.');
      }
      state.admin = true; state.adminUser = user;
      $('adminPassword').value = '';
      notify('Acesso administrativo autorizado.');
      updateAdminUI();
    } catch (err) {
      state.admin = false; state.adminUser = null;
      $('adminState').textContent = err.message || 'Não foi possível entrar.';
      notify(err.message || 'Falha no acesso administrativo.');
      updateAdminUI();
    } finally {
      $('adminLoginButton').disabled = false; $('adminLoginButton').textContent = 'Entrar';
    }
  }
  async function logoutAdmin() {
    await state.client.auth.signOut();
    state.admin = false; state.adminUser = null;
    notify('Sessão administrativa encerrada.');
    updateAdminUI();
  }
  async function deleteAsset(id) {
    if (!state.admin || !state.adminUser || state.adminUser.id !== cfg.adminUserId) {
      notify('Ação não autorizada.'); return;
    }
    const item = state.assets.find(asset => String(asset.id) === String(id));
    if (!item) return;
    if (!window.confirm(`Confirma excluir definitivamente a mídia "${item.title}"? Esta ação não pode ser desfeita.`)) return;
    try {
      const { error: storageError } = await state.client.storage.from(cfg.bucket).remove([item.object_path]);
      if (storageError) throw new Error(`O arquivo não foi removido do armazenamento: ${storageError.message}`);
      const { error: rowError } = await state.client.from(cfg.table || 'media_assets').delete().eq('id', item.id);
      if (rowError) throw new Error(`O arquivo foi removido, mas o registro não: ${rowError.message}. Avise o administrador para corrigir o catálogo.`);
      notify('Mídia excluída com sucesso.');
      await loadAssets();
    } catch (err) {
      console.error(err); notify(err.message || 'Não foi possível excluir a mídia.');
    }
  }
  async function restoreAdminSession() {
    if (!state.client || !cfg.adminUserId) return;
    const { data } = await state.client.auth.getSession();
    const user = data?.session?.user;
    if (user && user.id === cfg.adminUserId) { state.admin = true; state.adminUser = user; }
    else if (user) await state.client.auth.signOut();
    updateAdminUI();
    state.client.auth.onAuthStateChange((_event, session) => {
      const current = session?.user;
      if (current && current.id === cfg.adminUserId) { state.admin = true; state.adminUser = current; }
      else { state.admin = false; state.adminUser = null; }
      updateAdminUI();
    });
  }
  function init() {
    $('setupNotice').hidden = isConfigured();
    if (isConfigured()) {
      state.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      $('uploadButton').disabled = false;
      loadAssets();
      restoreAdminSession();
    } else {
      $('uploadButton').disabled = true;
      $('assetGrid').innerHTML = `<div class="empty-state"><span>⚙</span><strong>Conecte o repositório ao Supabase</strong><p>O layout está pronto. Siga o guia de instalação para ativar o armazenamento compartilhado.</p></div>`;
    }
    $('adminLoginForm').addEventListener('submit', loginAdmin);
    $('adminLogoutButton').addEventListener('click', logoutAdmin);
    $('assetGrid').addEventListener('click', async e => {
      const del = e.target.closest('[data-delete]');
      if (del) { await deleteAsset(del.dataset.delete); return; }
    });
    $('fileInput').addEventListener('change', e => setFiles(e.target.files));
    $('uploadForm').addEventListener('submit', uploadFiles);
    $('searchInput').addEventListener('input', renderAssets);
    document.querySelectorAll('.filter-button').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); state.filter = btn.dataset.filter; renderAssets();
    }));
    const dz = $('dropzone');
    ['dragenter','dragover'].forEach(name => dz.addEventListener(name, e => {e.preventDefault();dz.classList.add('dragover');}));
    ['dragleave','drop'].forEach(name => dz.addEventListener(name, e => {e.preventDefault();dz.classList.remove('dragover');}));
    dz.addEventListener('drop', e => setFiles(e.dataTransfer.files));
    $('assetGrid').addEventListener('click', async e => {
      const copy = e.target.closest('[data-copy]'); const open = e.target.closest('[data-open]');
      if (copy) { try { await navigator.clipboard.writeText(copy.dataset.copy); notify('Link copiado! Cole-o no seu projeto Twine.'); } catch { notify('Não foi possível copiar automaticamente.'); } }
      if (open) window.open(open.dataset.open, '_blank', 'noopener,noreferrer');
    });
    document.querySelectorAll('.copy-example').forEach(btn => btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(btn.dataset.example.replaceAll('\\n','\n')); notify('Exemplo de código copiado.'); }
      catch { notify('Não foi possível copiar o exemplo.'); }
    }));
  }
  document.addEventListener('DOMContentLoaded', init);
})();
