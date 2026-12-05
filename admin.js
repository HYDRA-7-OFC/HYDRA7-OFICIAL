/* Painel HYDRA 7: autenticação e gerenciamento via Supabase */
(() => {
  const cfg = window.F7_SUPABASE_URL && window.F7_SUPABASE_KEY;
  const clientLib = window.supabase;
  const $ = (id) => document.getElementById(id);
  if (!cfg || !clientLib) {
    $("loginMessage").textContent = "Não foi possível carregar a configuração do Supabase.";
    return;
  }
  const db = clientLib.createClient(window.F7_SUPABASE_URL, window.F7_SUPABASE_KEY);
  const sections = {
    membros: { title:"MEMBROS", desc:"Gerencie o elenco oficial.", table:"membros_f7", fields:[
      ["nome","Nome","text",true],["nick","Nick no jogo","text",true],["id_jogo","ID do jogador","text",false],["patente","Patente","text",false],["funcao","Função","select",false,["Cura","Gás","Rush","Suporte","Full Gás"]],["ativo","Ativo","checkbox",false]
    ], columns:["nome","nick","id_jogo","patente","funcao","ativo"] },
    lines: { title:"LINES", desc:"Crie as equipes e organize as formações.", table:"lines_f7", fields:[
      ["nome","Nome da Line","text",true],["descricao","Descrição","textarea",false],["ativa","Ativa","checkbox",false]
    ], columns:["nome","descricao","ativa"] },
    resultados: { title:"RESULTADOS", desc:"Registre a pontuação da GG e confira automaticamente a meta de cada jogador.", table:"resultados_f7", fields:[], columns:[] },
    campeonatos: { title:"CAMPEONATOS", desc:"Registre campanhas e colocações da organização.", table:"campeonatos_f7", fields:[
      ["nome","Nome do campeonato","text",true],["colocacao","Colocação","text",false],["descricao","Descrição","textarea",false],["data_inicio","Data de início","date",false],["data_fim","Data de término","date",false]
    ], columns:["nome","colocacao","descricao","data_inicio","data_fim"] },
    noticias: { title:"NOTÍCIAS", desc:"Publique avisos no espaço oficial da HYDRA 7.", table:"noticias_f7", fields:[
      ["titulo","Título","text",true],["conteudo","Conteúdo","textarea",true],["imagem_url","URL da imagem (opcional)","url",false],["publicado","Publicado","checkbox",false]
    ], columns:["titulo","conteudo","publicado","criado_em"] },
    advertencias: { title:"ADVERTÊNCIAS", desc:"Registre ocorrências administrativas dos membros.", table:"advertencias_f7", fields:[
      ["membro_id","ID do membro (opcional)","text",false],["nick","Nick","text",true],["motivo","Motivo","textarea",true],["data_advertencia","Data","date",true]
    ], columns:["nick","motivo","data_advertencia"] }
  };
  let active = "membros";
  let editingId = null;
  const setMessage = (id, msg, bad=false) => { $(id).textContent = msg || ""; $(id).classList.toggle("error", !!bad); };
  const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const pretty = (v) => v === true ? "Sim" : v === false ? "Não" : (v ?? "—");
  function renderTabs() {
    $("adminTabs").innerHTML = Object.entries(sections).map(([key,s]) => '<button type="button" class="admin-tab '+(key===active?'active':'')+'" data-tab="'+key+'">'+s.title+'</button>').join("");
    $("adminTabs").querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { active=b.dataset.tab; editingId=null; $("editor").hidden=true; renderTabs(); loadRows(); }));
  }
  function renderField(f, value) {
    const [name,label,type,required,options] = f;
    const val = value ?? "";
    if (type === "checkbox") return '<label class="admin-check"><input name="'+name+'" type="checkbox" '+(val===true?'checked':'')+'> '+label+'</label>';
    if (type === "textarea") return '<label class="field"><span>'+label+'</span><textarea name="'+name+'" '+(required?'required':'')+' rows="3">'+escapeHtml(val)+'</textarea></label>';
    if (type === "select") return '<label class="field"><span>'+label+'</span><select name="'+name+'"><option value="">Selecione</option>'+options.map(o=>'<option '+(o===val?'selected':'')+'>'+o+'</option>').join("")+'</select></label>';
    return '<label class="field"><span>'+label+'</span><input name="'+name+'" type="'+type+'" value="'+escapeHtml(val)+'" '+(required?'required':'')+'></label>';
  }
  function openEditor(row=null) {
    if(active==="resultados"){openGGResultEditor();return;}
    const s=sections[active]; editingId=row?.id ?? null;
    $("editor").innerHTML='<form id="recordForm"><div class="editor-head"><h3>'+(row?'EDITAR '+s.title:'NOVO '+(active==="lines"?"LINE":s.title.slice(0,-1)))+'</h3><button type="button" id="cancelEdit" class="text-button">FECHAR ×</button></div><div class="editor-grid">'+s.fields.map(f=>renderField(f,row?.[f[0]])).join("")+'</div><div class="editor-actions"><button class="button button-red" type="submit">SALVAR LINE</button></div><p id="editorMessage" class="admin-message"></p></form>';
    $("editor").hidden=false;
    $("cancelEdit").addEventListener("click",()=>{$("editor").hidden=true;editingId=null;});
    $("recordForm").addEventListener("submit",saveRecord);
    $("editor").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function saveRecord(ev) {
    ev.preventDefault();
    const s=sections[active], form=new FormData(ev.currentTarget), payload={};
    s.fields.forEach(f=>{ const [name,,type]=f; if(type==="checkbox") payload[name]=!!ev.currentTarget.elements[name].checked; else { const v=form.get(name); if(v!==null && v!=="") payload[name]=type==="number"?Number(v):v; } });
    const result=editingId ? await db.from(s.table).update(payload).eq("id",editingId) : await db.from(s.table).insert(payload);
    if(result.error){$("editorMessage").textContent=result.error.message;return;}
    $("editor").hidden=true;editingId=null;setMessage("dashboardMessage",active==="lines"?"Line salva. Agora use JOGADORES no card para montar a equipe.":"Registro salvo.");loadRows();
  }
  async function setStatus(id,status) {
    const {error}=await db.from("inscricoes_f7").update({status}).eq("id",id);
    if(error){setMessage("dashboardMessage",error.message,true);return;}
    setMessage("dashboardMessage","Inscrição marcada como "+status+".");loadRows();
  }
  async function removeRow(id, row=null) {
    if(!confirm(active==="membros"?"Este membro deixará de aparecer no site oficial. Deseja continuar?":"Tem certeza que deseja excluir este registro?")) return;
    if(active==="membros") {
      const {error}=await db.from("membros_f7").update({ativo:false}).eq("id",id);
      if(error){setMessage("dashboardMessage",error.message,true);return;}
      setMessage("dashboardMessage","Membro removido do elenco oficial. A inscrição foi mantida no histórico.");
      await loadRows();
      return;
    }
    if(active==="lines") {
      const {error:linkError}=await db.from("line_membros_f7").delete().eq("line_id",id);
      if(linkError){setMessage("dashboardMessage",linkError.message,true);return;}
    }
    const {error}=await db.from(sections[active].table).delete().eq("id",id);
    if(error){setMessage("dashboardMessage",error.message,true);return;}
    setMessage("dashboardMessage","Registro excluído.");
    loadRows();
  }
  const normalizeSearch = value => String(value ?? "").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const roleKey = value => {
    const v=normalizeSearch(value);
    if(v.includes("cura")) return "cura";
    if(v.includes("gas")) return "gas";
    if(v.includes("rush")) return "rush";
    if(v.includes("suporte")) return "suporte";
    return v;
  };
  function renderMemberCards(data) {
    const activeCount=data.filter(m=>m.ativo!==false).length;
    $("tableWrap").innerHTML='<div class="admin-member-count"><span>MEMBROS ATIVOS</span><strong>'+activeCount+'</strong></div><div class="member-tools admin-member-tools"><label><span>PROCURAR POR NICK</span><input id="adminMemberSearch" type="search" placeholder="Digite parte do nick, mesmo personalizado"></label><label><span>FILTRAR POR FUNÇÃO</span><select id="adminMemberRole"><option value="">Todas as funções</option><option value="cura">Cura</option><option value="gas">Gás / Full Gás</option><option value="rush">Rush</option><option value="suporte">Suporte</option></select></label><label><span>STATUS</span><select id="adminMemberStatus"><option value="ativos">Somente ativos</option><option value="todos">Todos</option><option value="inativos">Somente inativos</option></select></label></div><div id="adminMemberCards" class="admin-member-grid"></div>';
    const search=$("adminMemberSearch"), role=$("adminMemberRole"), status=$("adminMemberStatus"), grid=$("adminMemberCards");
    const render=()=>{
      const term=normalizeSearch(search.value), selected=role.value, state=status.value;
      const filtered=data.filter(m=>{
        const text=normalizeSearch(m.nick||"").includes(term)||normalizeSearch(m.nome||"").includes(term);
        const roleMatch=!selected||roleKey(m.funcao)===selected;
        const statusMatch=state==="todos"||(state==="ativos"&&m.ativo!==false)||(state==="inativos"&&m.ativo===false);
        return text&&roleMatch&&statusMatch;
      });
      if(!filtered.length){grid.innerHTML='<div class="empty-state"><h3>NENHUM MEMBRO ENCONTRADO</h3><p>Altere a busca ou os filtros para ver outros jogadores.</p></div>';return;}
      grid.innerHTML=filtered.map(m=>'<article class="admin-member-card"><div class="admin-member-top"><span class="admin-member-tag">HYDRA 7 • ELENCO</span><span class="admin-member-state '+(m.ativo===false?'inactive':'')+'">'+(m.ativo===false?'INATIVO':'ATIVO')+'</span></div><h3>'+escapeHtml(m.nick||m.nome||"Jogador")+'</h3>'+(m.nome&&m.nick&&m.nome!==m.nick?'<p class="admin-member-realname">'+escapeHtml(m.nome)+'</p>':'')+'<div class="admin-member-info"><span><b>FUNÇÃO</b>'+escapeHtml(pretty(m.funcao))+'</span><span><b>PATENTE</b>'+escapeHtml(pretty(m.patente))+'</span><span><b>ID FREE FIRE</b>'+escapeHtml(pretty(m.id_jogo))+'</span></div><div class="row-actions"><button data-edit="'+m.id+'">EDITAR</button>'+(m.ativo===false?'':'<button class="danger" data-delete="'+m.id+'">REMOVER DO SITE</button>')+'</div></article>').join("");
      grid.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>openEditor(data.find(m=>String(m.id)===b.dataset.edit))));
      grid.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.delete)));
    };
    search.addEventListener("input",render);role.addEventListener("change",render);status.addEventListener("change",render);render();
  }
  async function openLinePlayers(line) {
    const [{data:members,error:memberError},{data:links,error:linkError}]=await Promise.all([
      db.from("membros_f7").select("id,nick,nome,id_jogo,funcao").eq("ativo",true).order("nick"),
      db.from("line_membros_f7").select("membro_id,funcao").eq("line_id",line.id)
    ]);
    if(memberError||linkError){setMessage("dashboardMessage","Não foi possível abrir os jogadores: "+(memberError?.message||linkError?.message),true);return;}
    const roleOptions=["Rush","Cura","Gás","Suporte"];
    const normalizeRole=value=>{
      const v=normalizeSearch(value);
      if(v==="rush") return "Rush";
      if(v==="cura"||v==="curandeiro") return "Cura";
      if(v==="gas"||v==="fullgas") return "Gás";
      if(v==="suporte") return "Suporte";
      return "";
    };
    const selected=new Set((links||[]).map(x=>String(x.membro_id)));
    const savedRoles=new Map((links||[]).map(x=>[String(x.membro_id),normalizeRole(x.funcao)]));
    const overlay=document.createElement("div");
    overlay.className="line-modal-backdrop";
    overlay.id="linePlayersModal";
    overlay.innerHTML='<section class="line-modal" role="dialog" aria-modal="true" aria-labelledby="lineModalTitle"><div class="line-modal-head"><div><p class="line-modal-kicker">ORGANIZAÇÃO HYDRA 7</p><h3 id="lineModalTitle">JOGADORES · '+escapeHtml(line.nome)+'</h3><p>Selecione os membros e defina a função de cada um nesta Line.</p></div><button type="button" class="line-modal-close" id="closeLineModal">×</button></div><div class="line-modal-tools"><input id="lineModalSearch" type="search" placeholder="Pesquisar membro por nick ou nome..."><span id="lineModalCount">'+selected.size+' selecionado(s)</span></div><button type="button" class="line-member-select-trigger" id="lineMemberToggle"><span id="lineMemberSelectText">Selecionar jogadores</span><b>⌄</b></button><label class="field line-captain-field"><span>CAPITÃO DA LINE</span><select id="lineCaptainSelect"><option value="">Selecione o capitão</option></select></label><div class="line-member-dropdown" id="lineMemberDropdown" hidden><div class="line-modal-list">'+(members||[]).map(m=>{
      const id=String(m.id);
      const checked=selected.has(id);
      const role=savedRoles.get(id)||normalizeRole(m.funcao);
      return '<div class="line-modal-member"><label class="line-modal-member-pick"><input type="checkbox" name="line_member" value="'+escapeHtml(id)+'" '+(checked?'checked':'')+'><span class="line-modal-member-text"><strong>'+escapeHtml(m.nick||m.nome||"Jogador")+'</strong><small>'+escapeHtml([m.nome&&m.nick&&m.nome!==m.nick?m.nome:"",m.id_jogo?"ID "+m.id_jogo:""].filter(Boolean).join(" · ")||"Membro ativo")+'</small></span><span class="line-modal-check">✓</span></label><label class="line-member-role-wrap"><span>FUNÇÃO NA LINE</span><select class="line-member-role" data-member-role="'+escapeHtml(id)+'" '+(checked?'':'disabled')+'><option value="">Selecione</option>'+roleOptions.map(o=>'<option value="'+o+'" '+(role===o?'selected':'')+'>'+o+'</option>').join("")+'</select></label></div>';
    }).join("")+'</div></div><div class="line-modal-footer"><span class="line-modal-hint">Cada jogador precisa ter uma função definida nesta Line.</span><div><button type="button" class="button button-outline" id="cancelLinePlayers">CANCELAR</button><button type="button" class="button button-red" id="saveLinePlayers">SALVAR JOGADORES</button></div></div><p id="lineModalMessage" class="admin-message"></p></section>';
    document.body.appendChild(overlay);
    const close=()=>overlay.remove();
    $("closeLineModal").addEventListener("click",close);
    $("cancelLinePlayers").addEventListener("click",close);
    overlay.addEventListener("click",ev=>{if(ev.target===overlay)close();});
    const checkboxes=()=>[...overlay.querySelectorAll('input[name="line_member"]:checked')];
    const updateCount=()=>{const n=checkboxes().length;$("lineModalCount").textContent=n+" selecionado(s)";$("lineMemberSelectText").textContent=n? n+" jogador(es) selecionado(s)":"Selecionar jogadores";};
    const captainSelect=$("lineCaptainSelect");
    const updateCaptainOptions=()=>{
      const previous=captainSelect.value||String(line.capitao_id||"");
      const chosen=checkboxes().map(el=>el.value);
      captainSelect.innerHTML='<option value="">Selecione o capitão</option>'+(members||[]).filter(m=>chosen.includes(String(m.id))).map(m=>'<option value="'+escapeHtml(m.id)+'">'+escapeHtml(m.nick||m.nome||"Jogador")+'</option>').join("");
      captainSelect.value=chosen.includes(previous)?previous:"";
    };
    overlay.querySelectorAll('input[name="line_member"]').forEach(el=>el.addEventListener("change",()=>{
      const roleSelect=overlay.querySelector('[data-member-role="'+el.value+'"]');
      roleSelect.disabled=!el.checked;
      if(el.checked&&!roleSelect.value) roleSelect.value=normalizeRole((members||[]).find(m=>String(m.id)===el.value)?.funcao);
      updateCount();updateCaptainOptions();
    }));
    updateCount();
    updateCaptainOptions();
    $("lineMemberToggle").addEventListener("click",()=>{$("lineMemberDropdown").hidden=!$("lineMemberDropdown").hidden;});
    $("lineModalSearch").addEventListener("input",ev=>{
      const term=normalizeSearch(ev.target.value);
      overlay.querySelectorAll(".line-modal-member").forEach(el=>{el.hidden=!normalizeSearch(el.querySelector(".line-modal-member-pick").textContent).includes(term);});
    });
    $("saveLinePlayers").addEventListener("click",async()=>{
      const chosen=checkboxes();
      const ids=chosen.map(el=>el.value);
      const captainId=$("lineCaptainSelect").value;
      if(captainId&&!ids.includes(captainId)){$("lineModalMessage").textContent="O capitão também precisa estar selecionado como jogador da Line.";return;}
      const rows=chosen.map(el=>({line_id:line.id,membro_id:el.value,funcao:overlay.querySelector('[data-member-role="'+el.value+'"]').value}));
      if(rows.some(row=>!row.funcao)){$("lineModalMessage").textContent="Selecione Rush, Cura, Gás ou Suporte para cada jogador marcado.";return;}
      $("saveLinePlayers").disabled=true;
      $("lineModalMessage").textContent="Salvando jogadores e funções...";
      const {error:clearCurrentError}=await db.from("line_membros_f7").delete().eq("line_id",line.id);
      if(clearCurrentError){$("lineModalMessage").textContent=clearCurrentError.message;$("saveLinePlayers").disabled=false;return;}
      if(ids.length){
        const {error:moveError}=await db.from("line_membros_f7").delete().in("membro_id",ids).neq("line_id",line.id);
        if(moveError){$("lineModalMessage").textContent=moveError.message;$("saveLinePlayers").disabled=false;return;}
        const {error:insertError}=await db.from("line_membros_f7").insert(rows);
        if(insertError){$("lineModalMessage").textContent=insertError.message;$("saveLinePlayers").disabled=false;return;}
      }
      const {error:captainError}=await db.from("lines_f7").update({capitao_id:captainId||null}).eq("id",line.id);
      if(captainError){$("lineModalMessage").textContent="Jogadores salvos, mas não foi possível salvar o capitão: "+captainError.message;$("saveLinePlayers").disabled=false;return;}
      close();setMessage("dashboardMessage","Jogadores, funções e capitão da "+line.nome+" atualizados.");await loadRows();
    });
  }
  async function renderLineCards(lines) {
    const [{data:links,error:linkError},{data:members,error:memberError}]=await Promise.all([
      db.from("line_membros_f7").select("line_id,membro_id,funcao"),
      db.from("membros_f7").select("id,nick,nome,funcao,ativo")
    ]);
    if(linkError||memberError){$("tableWrap").innerHTML='<p class="admin-error">Erro ao carregar jogadores das Lines: '+escapeHtml(linkError?.message||memberError?.message)+'</p>';return;}
    const activeMembers=(members||[]).filter(m=>m.ativo!==false);
    const assignedIds=new Set((links||[]).map(x=>String(x.membro_id)));
    const unassigned=activeMembers.filter(m=>!assignedIds.has(String(m.id)));
    const targetForRole=value=>{
      const key=roleKey(value);
      if(key==="rush")return 125;
      if(key==="cura"||key==="gas"||key==="suporte")return 70;
      return null;
    };
    const lineCards=lines.map(line=>{
      const lineLinks=(links||[]).filter(x=>String(x.line_id)===String(line.id));
      const ids=lineLinks.map(x=>String(x.membro_id));
      const players=activeMembers.filter(m=>ids.includes(String(m.id)));
      const captain=activeMembers.find(m=>String(m.id)===String(line.capitao_id));
      const roster=players.map(m=>{
        const link=lineLinks.find(x=>String(x.membro_id)===String(m.id));
        const role=link?.funcao||m.funcao||"";
        return {member:m,role,target:targetForRole(role)};
      });
      const complete=roster.length>0&&roster.every(p=>p.target!==null);
      const total=complete?roster.reduce((sum,p)=>sum+p.target,0):null;
      const targetMarkup='<div class="admin-line-target" data-line-target><span>META CALCULADA DA LINE</span><strong>'+(complete?total+' PONTOS':'PENDENTE')+'</strong><small>'+(complete?'Meta total somando a função de cada jogador':'Defina uma função válida para todos os jogadores')+'</small></div>';
      return '<article class="admin-line-card"><div class="admin-line-card-head"><div><span class="admin-line-kicker">FORMAÇÃO OFICIAL HYDRA 7</span><h3>'+escapeHtml(line.nome)+'</h3></div><span class="admin-line-count">'+players.length+' MEMBRO(S)</span></div><p class="admin-line-captain">CAPITÃO: <strong>'+escapeHtml(captain?.nick||captain?.nome||"Não definido")+'</strong></p><p class="admin-line-description">'+escapeHtml(line.descricao||"Sem descrição cadastrada.")+'</p>'+targetMarkup+'<div class="admin-line-roster">'+(roster.length?roster.map(p=>'<div class="admin-line-roster-member"><span class="admin-line-avatar">'+escapeHtml(String(p.member.nick||p.member.nome||"HYDRA 7").trim().slice(0,2).toUpperCase())+'</span><span><strong>'+escapeHtml(p.member.nick||p.member.nome||"Jogador")+'</strong><small>'+escapeHtml(p.role||"Função não definida")+'</small></span>'+(p.target!==null?'<span class="admin-line-player-target">'+p.target+' pts</span>':'<span class="admin-line-player-target pending">Meta pendente</span>')+'</div>').join(""):'<p class="admin-line-empty">Nenhum jogador vinculado. Clique em JOGADORES para montar esta equipe.</p>')+'</div><div class="admin-line-actions"><button type="button" class="button button-red" data-players="'+line.id+'">JOGADORES</button><button type="button" class="button button-outline" data-edit="'+line.id+'">EDITAR LINE</button><button type="button" class="button button-outline line-delete" data-delete="'+line.id+'">EXCLUIR</button></div></article>';
    }).join("");
    const showTargets=localStorage.getItem("hydra7_show_line_targets")!=="false";
    const tabs='<div class="admin-lines-subtabs"><button type="button" class="admin-lines-subtab active" data-lines-view="lines">LINES ('+lines.length+')</button><button type="button" class="admin-lines-subtab" data-lines-view="free">MEMBROS SEM LINE ('+unassigned.length+')</button></div>';
    const heading='<div class="admin-lines-heading"><div><h3>ORGANIZAÇÃO DAS LINES</h3><p>Monte suas formações e acompanhe os jogadores disponíveis.</p></div><label class="admin-lines-target-toggle"><input id="adminShowLineTargets" type="checkbox" '+(showTargets?'checked':'')+'><span>Mostrar metas calculadas</span></label></div>';
    $("tableWrap").innerHTML=heading+tabs+'<div id="adminLinesContent"><div class="admin-line-grid">'+(lineCards||'<p class="admin-line-empty">Nenhuma Line cadastrada.</p>')+'</div></div>';
    const targetToggle=$("adminShowLineTargets");
    const applyTargetVisibility=()=>{$("tableWrap").querySelectorAll("[data-line-target]").forEach(el=>el.hidden=!targetToggle.checked);};
    targetToggle.addEventListener("change",()=>{localStorage.setItem("hydra7_show_line_targets",String(targetToggle.checked));applyTargetVisibility();});
    applyTargetVisibility();
    const bindLineActions=()=>{
      $("tableWrap").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>openEditor(lines.find(x=>String(x.id)===b.dataset.edit))));
      $("tableWrap").querySelectorAll("[data-players]").forEach(b=>b.addEventListener("click",()=>openLinePlayers(lines.find(x=>String(x.id)===b.dataset.players))));
      $("tableWrap").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.delete)));
    };
    bindLineActions();
    const freeTab=$("tableWrap").querySelector('[data-lines-view="free"]');
    const linesTab=$("tableWrap").querySelector('[data-lines-view="lines"]');
    const renderFreeMembers=()=>{
      $("tableWrap").querySelectorAll("[data-lines-view]").forEach(b=>b.classList.toggle("active",b===freeTab));
      const rows=unassigned.map(m=>'<article class="admin-free-member"><div><strong>'+escapeHtml(m.nick||m.nome||"Jogador")+'</strong><small>'+escapeHtml(m.nome&&m.nick&&m.nome!==m.nick?m.nome:"Sem Line atribuída")+'</small></div><div class="admin-free-member-assign"><select data-free-line="'+escapeHtml(m.id)+'"><option value="">Escolha a Line</option>'+lines.map(l=>'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>').join("")+'</select><select data-free-role="'+escapeHtml(m.id)+'"><option value="">Função</option><option>Rush</option><option>Cura</option><option>Gás</option><option>Suporte</option></select><button type="button" class="button button-red" data-assign-free="'+escapeHtml(m.id)+'">ADICIONAR</button></div></article>').join("");
      $("adminLinesContent").innerHTML='<div class="admin-free-members-head"><div><h3>MEMBROS SEM LINE</h3><p>Jogadores ativos que ainda não estão vinculados a nenhuma formação.</p></div><button type="button" class="button button-outline" id="createLineFromFree">+ CRIAR LINE</button></div>'+(unassigned.length?'<div class="admin-free-members-list">'+rows+'</div>':'<div class="empty-state"><h3>TODOS OS MEMBROS ESTÃO EM UMA LINE</h3><p>Crie uma nova Line para continuar organizando o elenco.</p></div>');
      $("createLineFromFree").addEventListener("click",()=>openEditor());
      $("tableWrap").querySelectorAll("[data-assign-free]").forEach(button=>button.addEventListener("click",async()=>{
        const id=button.dataset.assignFree;
        const lineId=$("tableWrap").querySelector('[data-free-line="'+id+'"]').value;
        const role=$("tableWrap").querySelector('[data-free-role="'+id+'"]').value;
        if(!lineId||!role){setMessage("dashboardMessage","Escolha uma Line e uma função para adicionar o jogador.",true);return;}
        button.disabled=true;
        const {error}=await db.from("line_membros_f7").insert({line_id:lineId,membro_id:id,funcao:role});
        if(error){setMessage("dashboardMessage","Não foi possível adicionar: "+error.message,true);button.disabled=false;return;}
        setMessage("dashboardMessage","Jogador adicionado à Line.");
        await loadRows();
      }));
    };
    freeTab.addEventListener("click",renderFreeMembers);
    linesTab.addEventListener("click",()=>{
      $("tableWrap").querySelectorAll("[data-lines-view]").forEach(b=>b.classList.toggle("active",b===linesTab));
      $("adminLinesContent").innerHTML='<div class="admin-line-grid">'+(lineCards||'<p class="admin-line-empty">Nenhuma Line cadastrada.</p>')+'</div>';
      applyTargetVisibility();bindLineActions();
    });
  }
  const ggTargetForRole = value => {
    const key=roleKey(value);
    if(key==="rush")return 125;
    if(key==="cura"||key==="gas"||key==="suporte")return 70;
    return null;
  };
  async function openGGResultEditor() {
    const [{data:links,error:linkError},{data:members,error:memberError},{data:lines,error:lineError}] = await Promise.all([
      db.from("line_membros_f7").select("line_id,membro_id,funcao"),
      db.from("membros_f7").select("id,nick,nome").eq("ativo",true).order("nick"),
      db.from("lines_f7").select("id,nome").order("nome")
    ]);
    if(linkError||memberError||lineError){setMessage("dashboardMessage","Não foi possível carregar os dados da GG: "+(linkError?.message||memberError?.message||lineError?.message),true);return;}
    const editor=$("editor");
    const now=new Date();
    const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const friday=new Date(today);
    friday.setDate(today.getDate()-(today.getDay()===5?0:today.getDay()===6?1:today.getDay()===0?2:today.getDay()+2));
    const dateValue=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    const saturday=new Date(friday);saturday.setDate(friday.getDate()+1);
    editor.innerHTML='<form id="ggResultForm"><div class="editor-head"><h3>NOVO RESULTADO DA GG</h3><button type="button" id="cancelEdit" class="text-button">FECHAR ×</button></div><div class="editor-grid"><label class="field"><span>SEXTA-FEIRA DA GG</span><input id="ggFriday" type="date" required value="'+dateValue(friday)+'"><small class="field-hint">Escolha a sexta. O sábado consecutivo será preenchido automaticamente.</small></label><label class="field"><span>SÁBADO DA GG</span><input id="ggSaturday" type="date" readonly value="'+dateValue(saturday)+'"></label><label class="field"><span>DIA DA PONTUAÇÃO</span><select id="ggDay"><option value="sexta">Sexta-feira</option><option value="sabado">Sábado</option></select></label><label class="field"><span>PESQUISAR NICK DO JOGADOR</span><input id="ggMemberSearch" type="search" placeholder="Digite o nick, mesmo com símbolos..." autocomplete="off"><select id="ggMember" required><option value="">Pesquise e selecione o jogador</option></select><small class="field-hint">A Line e a função serão identificadas automaticamente.</small></label><label class="field"><span>PONTUAÇÃO DO JOGADOR NESTE DIA</span><input id="ggPoints" type="number" min="0" step="1" required placeholder="Ex.: 132"></label></div><div id="ggMetaPreview" class="gg-meta-preview"><span>LINE E META</span><strong>Pesquise e selecione um jogador.</strong></div><div class="editor-actions"><button class="button button-red" type="submit">SALVAR PONTUAÇÃO</button></div><p id="editorMessage" class="admin-message"></p></form>';
    editor.hidden=false;editingId=null;
    $("cancelEdit").addEventListener("click",()=>{editor.hidden=true;});
    const fridayInput=$("ggFriday"),saturdayInput=$("ggSaturday"),daySelect=$("ggDay"),search=$("ggMemberSearch"),select=$("ggMember"),preview=$("ggMetaPreview");
    const getFridaySaturday=()=>{
      const d=new Date(fridayInput.value+"T12:00:00");
      const sat=new Date(d);sat.setDate(d.getDate()+1);
      saturdayInput.value=dateValue(sat);
      return {friday:fridayInput.value,saturday:dateValue(sat)};
    };
    const updateDates=()=>{
      if(!fridayInput.value)return;
      const d=new Date(fridayInput.value+"T12:00:00");
      if(d.getDay()!==5){$("editorMessage").textContent="A primeira data precisa ser uma sexta-feira.";fridayInput.setCustomValidity("Escolha uma sexta-feira.");return;}
      fridayInput.setCustomValidity("");$("editorMessage").textContent="";
      getFridaySaturday();
    };
    const playerRows=(members||[]).map(m=>{
      const link=(links||[]).find(x=>String(x.membro_id)===String(m.id));
      const line=(lines||[]).find(l=>String(l.id)===String(link?.line_id));
      return {...m,link,line,role:link?.funcao||"",target:ggTargetForRole(link?.funcao||"")};
    }).filter(m=>m.link&&m.line);
    const getSelected=()=>playerRows.find(m=>String(m.id)===String(select.value));
    const updatePreview=()=>{
      const m=getSelected();
      if(!m){preview.innerHTML='<span>LINE E META</span><strong>Pesquise e selecione um jogador.</strong>';return;}
      preview.innerHTML='<span>LINE IDENTIFICADA: '+escapeHtml(m.line.nome)+' · FUNÇÃO: '+escapeHtml(m.role||"Não definida")+'</span><strong>'+(m.target===null?'META INDIVIDUAL NÃO CADASTRADA':'META INDIVIDUAL: '+m.target+' PONTOS')+'</strong><small>A soma da Line considera os lançamentos de sexta e sábado.</small>';
    };
    const filterMembers=()=>{
      const term=normalizeSearch(search.value);
      const matches=playerRows.filter(m=>normalizeSearch((m.nick||"")+" "+(m.nome||"")).includes(term));
      select.innerHTML='<option value="">'+(matches.length?'Selecione o jogador encontrado':'Nenhum jogador encontrado')+'</option>'+matches.map(m=>'<option value="'+escapeHtml(m.id)+'">'+escapeHtml(m.nick||m.nome||"Jogador")+' · '+escapeHtml(m.line.nome)+'</option>').join("");
      updatePreview();
    };
    fridayInput.addEventListener("change",updateDates);
    search.addEventListener("input",filterMembers);
    select.addEventListener("change",updatePreview);
    $("ggResultForm").addEventListener("submit",async ev=>{
      ev.preventDefault();
      const form=ev.currentTarget;
      const submit=form.querySelector('button[type="submit"]');
      const message=$("editorMessage");
      try {
        updateDates();
        if(!fridayInput.checkValidity()){fridayInput.reportValidity();return;}
        const selected=getSelected(),points=Number($("ggPoints").value);
        if(!selected){message.textContent="Pesquise e selecione um jogador que esteja em uma Line.";return;}
        if(selected.target===null){message.textContent="Este jogador não possui função com meta cadastrada. Confira a função dele na Line.";return;}
        if(!Number.isFinite(points)||points<0||$("ggPoints").value===""){message.textContent="Informe uma pontuação válida.";return;}
        const dates=getFridaySaturday();
        const scoreDate=daySelect.value==="sexta"?dates.friday:dates.saturday;
        submit.disabled=true;
        message.textContent="Verificando e salvando pontuação...";
        const {data:existing,error:existingError}=await db.from("resultados_f7").select("id").eq("membro_id",String(selected.id)).eq("data_resultado",scoreDate).limit(1);
        if(existingError)throw new Error("Não foi possível verificar lançamentos anteriores: "+existingError.message);
        if(existing?.length){message.textContent="Este jogador já tem pontuação lançada nesse dia. Exclua o registro anterior antes de lançar novamente.";submit.disabled=false;return;}
        const description="Line: "+selected.line.nome+" | Função: "+selected.role+" | Meta: "+selected.target+" pts | GG: "+dates.friday+" | Dia: "+scoreDate+" | META INDIVIDUAL "+(points>=selected.target?"BATIDA":"NÃO BATIDA");
        const payload={membro_id:String(selected.id),nick:selected.nick||selected.nome||"Jogador",pontos:points,colocacao:null,data_resultado:scoreDate,descricao:description};
        const {error}=await db.from("resultados_f7").insert(payload);
        if(error)throw new Error("Não foi possível salvar: "+error.message);
        message.textContent="Pontuação salva. Atualizando os resultados...";
        setMessage("dashboardMessage","Pontuação de "+(daySelect.value==="sexta"?"sexta-feira":"sábado")+" salva para "+(selected.nick||selected.nome)+".");
        await renderResultsManager();
        editor.hidden=true;
      } catch(err) {
        message.textContent="Erro ao salvar: "+(err?.message||String(err));
        setMessage("dashboardMessage",message.textContent,true);
        submit.disabled=false;
      }
    });
    editor.scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function renderResultsManager() {
    $("sectionTitle").textContent=sections.resultados.title;
    $("sectionDescription").textContent="Acompanhe a pontuação individual e o total das Lines somando sexta e sábado.";
    $("addButton").hidden=false;$("addButton").textContent="+ REGISTRAR GG";$("addButton").setAttribute("aria-label","Registrar resultado da GG");
    $("tableWrap").innerHTML='<p class="admin-loading">Carregando resultados...</p>';
    const [{data,error},{data:lines,error:lineError},{data:links,error:linkError}] = await Promise.all([
      db.from("resultados_f7").select("*").order("data_resultado",{ascending:false}).limit(300),
      db.from("lines_f7").select("id,nome"),
      db.from("line_membros_f7").select("line_id,membro_id,funcao")
    ]);
    if(error||lineError||linkError){$("tableWrap").innerHTML='<p class="admin-error">Erro ao carregar resultados: '+escapeHtml(error?.message||lineError?.message||linkError?.message)+'</p>';return;}
    if(!data?.length){$("tableWrap").innerHTML='<div class="empty-state"><h3>NENHUMA GG REGISTRADA</h3><p>Use REGISTRAR GG para lançar a pontuação de um jogador.</p></div>';return;}
    const targetForLine=lineId=>{
      const roster=(links||[]).filter(x=>String(x.line_id)===String(lineId));
      return roster.reduce((sum,x)=>sum+(ggTargetForRole(x.funcao)||0),0);
    };
    const grouped=new Map();
    data.forEach(r=>{
      const desc=String(r.descricao||"");
      const anchor=(desc.match(/GG:\s*(\d{4}-\d{2}-\d{2})/)||[])[1]||r.data_resultado||"Sem data";
      const lineName=(desc.match(/Line:\s*([^|]+)/)||[])[1]?.trim()||"Line não identificada";
      const key=anchor+"|"+lineName;
      if(!grouped.has(key))grouped.set(key,{anchor,lineName,rows:[],total:0});
      const group=grouped.get(key);group.rows.push(r);group.total+=Number(r.pontos)||0;
    });
    const cards=[...grouped.values()].sort((a,b)=>b.anchor.localeCompare(a.anchor)).map(group=>{
      const line=(lines||[]).find(l=>l.nome===group.lineName);
      const target=line?targetForLine(line.id):0;
      const hit=target>0&&group.total>=target;
      const rows=group.rows.sort((a,b)=>String(a.data_resultado).localeCompare(String(b.data_resultado))).map(r=>{
        const day=String(r.descricao||"").includes("Dia: "+r.data_resultado)?"":"";
        return '<div class="gg-result-card"><div class="gg-result-top"><span>'+escapeHtml(r.data_resultado||"Data não informada")+'</span><span class="gg-result-status old">'+(r.data_resultado===group.anchor?"SEXTA":"SÁBADO")+'</span></div><h3>'+escapeHtml(r.nick||"Jogador")+'</h3><strong class="gg-result-points">'+escapeHtml(r.pontos??"—")+' <small>PTS</small></strong><p>'+escapeHtml(r.descricao||"Sem detalhes cadastrados.")+'</p><div class="row-actions"><button class="danger" data-delete="'+escapeHtml(r.id)+'">EXCLUIR RESULTADO</button></div></div>';
      }).join("");
      return '<section class="gg-line-summary"><div class="admin-line-card-head"><div><span class="admin-line-kicker">GG · SEXTA + SÁBADO</span><h3>'+escapeHtml(group.lineName)+'</h3><small>'+escapeHtml(group.anchor)+' até '+escapeHtml((()=>{const d=new Date(group.anchor+"T12:00:00");d.setDate(d.getDate()+1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");})())+'</small></div></div><div class="gg-meta-preview"><span>TOTAL DA LINE · META '+(target||"N/D")+' PTS</span><strong>'+group.total+' / '+(target||"—")+' PONTOS · '+(hit?"META BATIDA":"META NÃO BATIDA")+'</strong></div><div class="gg-results-grid">'+rows+'</div></section>';
    }).join("");
    $("tableWrap").innerHTML=cards;
    $("tableWrap").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.delete)));
  }
  async function loadRows() {
    const s=sections[active];
    if(active==="resultados"){await renderResultsManager();return;}
    $("sectionTitle").textContent=s.title;$("sectionDescription").textContent=s.desc;
    $("addButton").hidden=!!s.readOnly;
    $("addButton").textContent=active==="membros"?"+ ADICIONAR MEMBRO":"+ ADICIONAR";
    $("addButton").setAttribute("aria-label",active==="membros"?"Adicionar membro ao site":"Adicionar registro");
    $("tableWrap").innerHTML='<p class="admin-loading">Carregando dados...</p>';
    const {data,error}=await db.from(s.table).select("*").limit(200);
    if(error){$("tableWrap").innerHTML='<p class="admin-error">Erro ao carregar: '+escapeHtml(error.message)+'</p>';return;}
    if(active==="membros"){renderMemberCards(data||[]);return;}
    if(!data?.length){$("tableWrap").innerHTML='<div class="empty-state"><h3>NENHUM REGISTRO</h3><p>Use o botão Adicionar para cadastrar o primeiro.</p></div>';return;}
    if(active==="lines"){await renderLineCards(data);return;}
    const cols=s.columns;
    let html='<div class="admin-table-scroll"><table class="data-table"><thead><tr>'+cols.map(c=>'<th>'+escapeHtml(c.replaceAll("_"," "))+'</th>').join("")+'<th>AÇÕES</th></tr></thead><tbody>';
    html+=data.map(row=>'<tr>'+cols.map(c=>'<td>'+escapeHtml(pretty(row[c]))+'</td>').join("")+'<td class="row-actions">'+(active==="inscricoes"?'<button data-status="Aprovado" data-id="'+row.id+'">Aprovar</button><button data-status="Reprovado" data-id="'+row.id+'">Reprovar</button>':(active==="vinculacoes"?'':'<button data-edit="'+row.id+'">Editar</button>'))+'<button class="danger" data-delete="'+(active==="vinculacoes"?encodeURIComponent(JSON.stringify(row)):row.id)+'">Excluir</button></td></tr>').join("");
    html+='</tbody></table></div>';$("tableWrap").innerHTML=html;
    $("tableWrap").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>openEditor(data.find(r=>String(r.id)===b.dataset.edit))));
    $("tableWrap").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>active==="vinculacoes"?removeRow(null,JSON.parse(decodeURIComponent(b.dataset.delete))):removeRow(b.dataset.delete)));
    $("tableWrap").querySelectorAll("[data-status]").forEach(b=>b.addEventListener("click",()=>setStatus(b.dataset.id,b.dataset.status)));
  }
  async function showDashboard(user) {
    const {data:admin,error}=await db.from("admins_f7").select("nome").eq("user_id",user.id).maybeSingle();
    if(error || !admin){await db.auth.signOut();setMessage("loginMessage","Esta conta não está autorizada como administradora.",true);return;}
    $("loginPanel").hidden=true;$("dashboard").hidden=false;
    $("welcome").textContent="Bem-vindo(a), "+(admin.nome||user.email)+".";
    renderTabs();await loadRows();
  }
  $("loginForm").addEventListener("submit",async ev=>{
    ev.preventDefault();setMessage("loginMessage","Verificando acesso...");
    const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if(error){setMessage("loginMessage","Não foi possível entrar: "+error.message,true);return;}
    await showDashboard(data.user);
  });
  $("addButton").addEventListener("click",()=>openEditor());
  $("logoutButton").addEventListener("click",async()=>{await db.auth.signOut();$("dashboard").hidden=true;$("loginPanel").hidden=false;$("password").value="";});
  db.auth.getSession().then(({data})=>{if(data.session)showDashboard(data.session.user);});
})();