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
      ["titulo","Título","text",true],["conteudo","Conteúdo","textarea",true],["imagem_url","Imagem da notícia","image",false],["publicado","Publicado","checkbox",false]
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
    if (type === "image") return '<div class="field admin-news-image-field"><span>'+label+'</span>'+(val?'<img class="admin-news-image-preview" src="'+escapeHtml(val)+'" alt="Imagem atual da notícia">':'<div class="admin-news-image-empty">Nenhuma imagem selecionada</div>')+'<input class="admin-news-image-input" name="imagem_arquivo" type="file" accept="image/jpeg,image/png,image/webp" style="display:block;width:100%;max-width:100%;padding:12px;border:1px solid #555;background:#111;color:#fff;font-size:14px"><small class="admin-news-image-help">Toque em Escolher arquivo e selecione JPG, PNG ou WEBP · até 10 MB.</small><p id="newsImageStatus" class="admin-message"></p></div>';
    if (type === "textarea") return '<label class="field"><span>'+label+'</span><textarea name="'+name+'" '+(required?'required':'')+' rows="3">'+escapeHtml(val)+'</textarea></label>';
    if (type === "select") return '<label class="field"><span>'+label+'</span><select name="'+name+'"><option value="">Selecione</option>'+options.map(o=>'<option '+(o===val?'selected':'')+'>'+o+'</option>').join("")+'</select></label>';
    return '<label class="field"><span>'+label+'</span><input name="'+name+'" type="'+type+'" value="'+escapeHtml(val)+'" '+(required?'required':'')+'></label>';
  }
  function openEditor(row=null) {
    if(active==="resultados"){openGGResultEditor();return;}
    const s=sections[active]; editingId=row?.id ?? null;
    $("editor").innerHTML='<form id="recordForm"><div class="editor-head"><h3>'+(row?'EDITAR '+s.title:'NOVO '+(active==="lines"?"LINE":s.title.slice(0,-1)))+'</h3><button type="button" id="cancelEdit" class="text-button">FECHAR ×</button></div><div class="editor-grid">'+s.fields.map(f=>renderField(f,row?.[f[0]])).join("")+'</div><div class="editor-actions"><button class="button button-red" type="submit">'+(active==="noticias"?"SALVAR NOTÍCIA":"SALVAR")+'</button></div><p id="editorMessage" class="admin-message"></p></form>';
    $("editor").hidden=false;
    $("cancelEdit").addEventListener("click",()=>{$("editor").hidden=true;editingId=null;});
    $("recordForm").addEventListener("submit",saveRecord);
    const newsImageInput=$("recordForm").querySelector('input[name="imagem_arquivo"]');
    if(newsImageInput) newsImageInput.addEventListener("change",()=>{
      const file=newsImageInput.files?.[0],status=$("newsImageStatus");
      if(!file)return;
      if(!file.type.startsWith("image/")){if(status)status.textContent="Arquivo inválido. Selecione uma imagem.";newsImageInput.value="";return;}
      if(file.size>10*1024*1024){if(status)status.textContent="Imagem acima de 10 MB. Escolha uma imagem de até 10 MB.";newsImageInput.value="";return;}
      const field=newsImageInput.closest(".admin-news-image-field");
      const emptyState=field?.querySelector(".admin-news-image-empty");
      if(emptyState)emptyState.remove();
      let preview=field?.querySelector(".admin-news-image-preview");
      if(!preview&&field){preview=document.createElement("img");preview.className="admin-news-image-preview";preview.alt="Prévia da imagem selecionada";field.insertBefore(preview,field.querySelector(".admin-news-image-button"));}
      if(preview){if(preview.dataset.objectUrl)URL.revokeObjectURL(preview.dataset.objectUrl);const objectUrl=URL.createObjectURL(file);preview.src=objectUrl;preview.dataset.objectUrl=objectUrl;}
      if(status)status.textContent="Imagem selecionada: "+file.name+". Toque em SALVAR NOTÍCIA para enviar.";
      const empty=field?.querySelector(".admin-news-image-empty");if(empty)empty.textContent="Imagem pronta para envio";
    });
    $("editor").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function saveRecord(ev) {
    ev.preventDefault();
    const s=sections[active], form=new FormData(ev.currentTarget), payload={};
    const submitButton=ev.currentTarget.querySelector('button[type="submit"]');
    s.fields.forEach(f=>{ const [name,,type]=f; if(type==="checkbox") payload[name]=!!ev.currentTarget.elements[name].checked; else if(type!=="image") { const v=form.get(name); if(v!==null && v!=="") payload[name]=type==="number"?Number(v):v; } });
    if(active==="noticias") {
      const file=ev.currentTarget.elements.imagem_arquivo?.files?.[0];
      if(file) {
        const status=$("newsImageStatus");
        if(!/^image\/(jpeg|png|webp)$/.test(file.type)){if(status)status.textContent="Formato inválido. Use JPG, PNG ou WEBP.";return;}
        if(file.size>10*1024*1024){if(status)status.textContent="Imagem acima de 10 MB. Escolha um arquivo de até 10 MB.";return;}
        if(status)status.textContent="Enviando imagem...";
        if(submitButton){submitButton.disabled=true;submitButton.textContent="ENVIANDO IMAGEM...";}
        try {
          const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
          const path="noticias/"+Date.now()+"-"+Math.random().toString(36).slice(2,8)+"."+ext;
          const {error:uploadError}=await db.storage.from("campeonatos-f7").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
          if(uploadError)throw uploadError;
          const {data:urlData}=db.storage.from("campeonatos-f7").getPublicUrl(path);
          payload.imagem_url=urlData.publicUrl;
        } catch(err) {
          if(status)status.textContent="Não foi possível enviar a imagem: "+(err.message||"erro desconhecido");
          if(submitButton){submitButton.disabled=false;submitButton.textContent="SALVAR NOTÍCIA";}
          return;
        }
      }
    }
    if(submitButton){submitButton.disabled=true;submitButton.textContent="SALVANDO...";}
    const result=editingId ? await db.from(s.table).update(payload).eq("id",editingId) : await db.from(s.table).insert(payload);
    if(result.error){$("editorMessage").textContent=result.error.message;if(submitButton){submitButton.disabled=false;submitButton.textContent=active==="noticias"?"SALVAR NOTÍCIA":"SALVAR";}return;}
    $("editor").hidden=true;editingId=null;setMessage("dashboardMessage",active==="lines"?"Line salva. Agora use JOGADORES no card para montar a equipe.":"Registro salvo.");loadRows();
  }
  async function setStatus(id,status) {
    const {error}=await db.from("inscricoes_f7").update({status}).eq("id",id);
    if(error){setMessage("dashboardMessage",error.message,true);return;}
    setMessage("dashboardMessage","Inscrição marcada como "+status+".");loadRows();
  }
  async function removeRow(id, row=null, permanent=false) {
    if(active==="membros" && permanent) {
      if(!confirm("ATENÇÃO: este membro será excluído definitivamente do cadastro e também removido de qualquer Line. Esta ação não pode ser desfeita. Continuar?")) return;
      const {error:linkError}=await db.from("line_membros_f7").delete().eq("membro_id",id);
      if(linkError){setMessage("dashboardMessage","Não foi possível remover o vínculo com a Line: "+linkError.message,true);return;}
      const {error}=await db.from("membros_f7").delete().eq("id",id);
      if(error){setMessage("dashboardMessage","Não foi possível excluir o membro: "+error.message,true);return;}
      setMessage("dashboardMessage","Membro excluído definitivamente do cadastro.");
      await loadRows();
      return;
    }
    if(!confirm(active==="membros"?"Este membro deixará de aparecer no site oficial. Deseja continuar?":"Tem certeza que deseja excluir este registro?")) return;
    if(active==="membros") {
      const button=document.querySelector('[data-delete="'+CSS.escape(String(id))+'"]');
      if(button){button.disabled=true;button.textContent="REMOVENDO...";}
      setMessage("dashboardMessage","Removendo membro do site...");
      try {
        const {data:memberToRemove,error:memberLookupError}=await db.from("membros_f7").select("nick,id_jogo").eq("id",id).maybeSingle();
        if(memberLookupError || !memberToRemove) {
          setMessage("dashboardMessage","Não foi possível identificar o membro antes da remoção: "+(memberLookupError?.message||"registro não encontrado"),true);
          if(button){button.disabled=false;button.textContent="REMOVER DO SITE";}
          return;
        }
        const result=await db.from("membros_f7").update({ativo:false},{count:"exact"}).eq("id",id).eq("ativo",true);
        if(result.error) {
          const [{data:{user:currentUser}},{data:adminRecord}] = await Promise.all([
            db.auth.getUser(),
            db.from("admins_f7").select("user_id").maybeSingle()
          ]);
          const uid=currentUser?.id||"não identificado";
          const email=currentUser?.email||"não identificado";
          const {data:matchingAdmin}=currentUser?.id
            ? await db.from("admins_f7").select("user_id").eq("user_id",currentUser.id).maybeSingle()
            : {data:null};
          setMessage("dashboardMessage","Falha ao remover membro: "+result.error.message+" | Sessão: "+email+" | UID: "+uid+" | Admin reconhecido: "+(matchingAdmin?"SIM":"NÃO"),true);
          if(button){button.disabled=false;button.textContent="REMOVER DO SITE";}
          return;
        }
        if(result.count===0) {
          setMessage("dashboardMessage","Nenhum membro foi atualizado. Atualize a lista e tente novamente; se persistir, precisamos revisar a permissão de administrador.",true);
          if(button){button.disabled=false;button.textContent="REMOVER DO SITE";}
          return;
        }
        let syncQuery=db.from("inscricoes_f7").update({status:"Removido"}).eq("status","Aprovado");
        if(memberToRemove.id_jogo) syncQuery=syncQuery.eq("jogador_id",String(memberToRemove.id_jogo));
        else if(memberToRemove.nick) syncQuery=syncQuery.eq("nick",memberToRemove.nick);
        else syncQuery=null;
        if(syncQuery) {
          const {error:syncError}=await syncQuery;
          if(syncError) {
            setMessage("dashboardMessage","Membro removido do site, mas não foi possível mover a inscrição para Membros removidos: "+syncError.message,true);
            await loadRows();
            return;
          }
        }
        setMessage("dashboardMessage","Membro removido do elenco oficial e movido para Membros removidos no painel de inscrições.");
        await loadRows();
      } catch(err) {
        setMessage("dashboardMessage","Erro inesperado ao remover: "+(err?.message||String(err)),true);
        if(button){button.disabled=false;button.textContent="REMOVER DO SITE";}
      }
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
    const activeCount=data.filter(m=>m.ativo===true).length;
    $("tableWrap").innerHTML='<div class="admin-member-count"><span>MEMBROS ATIVOS</span><strong>'+activeCount+'</strong></div><div class="member-tools admin-member-tools"><label><span>PROCURAR POR NICK</span><input id="adminMemberSearch" type="search" placeholder="Digite parte do nick, mesmo personalizado"></label><label><span>FILTRAR POR FUNÇÃO</span><select id="adminMemberRole"><option value="">Todas as funções</option><option value="cura">Cura</option><option value="gas">Gás / Full Gás</option><option value="rush">Rush</option><option value="suporte">Suporte</option></select></label><label><span>STATUS</span><select id="adminMemberStatus"><option value="ativos">Somente ativos</option><option value="todos">Todos</option><option value="inativos">Somente inativos</option></select></label></div><div id="adminMemberCards" class="admin-member-grid"></div>';
    const search=$("adminMemberSearch"), role=$("adminMemberRole"), status=$("adminMemberStatus"), grid=$("adminMemberCards");
    const render=()=>{
      const term=normalizeSearch(search.value), selected=role.value, state=status.value;
      const filtered=data.filter(m=>{
        const text=normalizeSearch(m.nick||"").includes(term)||normalizeSearch(m.nome||"").includes(term);
        const roleMatch=!selected||roleKey(m.funcao)===selected;
        const statusMatch=state==="todos"||(state==="ativos"&&m.ativo===true)||(state==="inativos"&&m.ativo!==true);
        return text&&roleMatch&&statusMatch;
      });
      if(!filtered.length){grid.innerHTML='<div class="empty-state"><h3>NENHUM MEMBRO ENCONTRADO</h3><p>Altere a busca ou os filtros para ver outros jogadores.</p></div>';return;}
      grid.innerHTML=filtered.map(m=>'<article class="admin-member-card"><div class="admin-member-top"><span class="admin-member-tag">HYDRA 7 • ELENCO</span><span class="admin-member-state '+(m.ativo!==true?'inactive':'')+'">'+(m.ativo!==true?'INATIVO':'ATIVO')+'</span></div><h3>'+escapeHtml(m.nick||m.nome||"Jogador")+'</h3>'+(m.nome&&m.nick&&m.nome!==m.nick?'<p class="admin-member-realname">'+escapeHtml(m.nome)+'</p>':'')+'<div class="admin-member-info"><span><b>FUNÇÃO</b>'+escapeHtml(pretty(m.funcao))+'</span><span><b>PATENTE</b>'+escapeHtml(pretty(m.patente))+'</span><span><b>ID FREE FIRE</b>'+escapeHtml(pretty(m.id_jogo))+'</span></div><div class="row-actions"><button data-edit="'+m.id+'">EDITAR</button>'+(m.ativo===true?'<button class="danger" data-delete="'+m.id+'">REMOVER DO SITE</button>':'<button class="danger" data-permanent-delete="'+m.id+'">EXCLUIR DEFINITIVAMENTE</button>')+'</div></article>').join("");
      grid.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>openEditor(data.find(m=>String(m.id)===b.dataset.edit))));
      grid.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.delete)));
      grid.querySelectorAll("[data-permanent-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.permanentDelete,null,true)));
    };
    search.addEventListener("input",render);role.addEventListener("change",render);status.addEventListener("change",render);render();
  }
  async function openLinePlayers(line) {
    const [{data:members,error:memberError},{data:links,error:linkError},{data:allLines,error:linesError}]=await Promise.all([
      db.from("membros_f7").select("id,nick,nome,id_jogo,funcao").eq("ativo",true).order("nick"),
      db.from("line_membros_f7").select("line_id,membro_id,funcao"),
      db.from("lines_f7").select("id,nome")
    ]);
    if(memberError||linkError||linesError){setMessage("dashboardMessage","Não foi possível abrir os jogadores: "+(memberError?.message||linkError?.message||linesError?.message),true);return;}
    const roleOptions=["Rush","Cura","Gás","Suporte"];
    const normalizeRole=value=>{
      const v=normalizeSearch(value);
      if(v==="rush") return "Rush";
      if(v==="cura"||v==="curandeiro") return "Cura";
      if(v==="gas"||v==="fullgas") return "Gás";
      if(v==="suporte") return "Suporte";
      return "";
    };
    const currentLinks=(links||[]).filter(x=>String(x.line_id)===String(line.id));
    const selected=new Set(currentLinks.map(x=>String(x.membro_id)));
    const savedRoles=new Map(currentLinks.map(x=>[String(x.membro_id),normalizeRole(x.funcao)]));
    const lineNameById=new Map((allLines||[]).map(x=>[String(x.id),x.nome]));
    const otherLineByMember=new Map((links||[]).filter(x=>String(x.line_id)!==String(line.id)).map(x=>[String(x.membro_id),lineNameById.get(String(x.line_id))||"outra Line"]));
    const overlay=document.createElement("div");
    overlay.className="line-modal-backdrop";
    overlay.id="linePlayersModal";
    overlay.innerHTML='<section class="line-modal" role="dialog" aria-modal="true" aria-labelledby="lineModalTitle"><div class="line-modal-head"><div><p class="line-modal-kicker">ORGANIZAÇÃO HYDRA 7</p><h3 id="lineModalTitle">JOGADORES · '+escapeHtml(line.nome)+'</h3><p>Selecione os membros e defina a função de cada um nesta Line.</p></div><button type="button" class="line-modal-close" id="closeLineModal">×</button></div><div class="line-modal-tools"><input id="lineModalSearch" type="search" placeholder="Pesquisar membro por nick ou nome..."><span id="lineModalCount">'+selected.size+' selecionado(s)</span></div><button type="button" class="line-member-select-trigger" id="lineMemberToggle"><span id="lineMemberSelectText">Selecionar jogadores</span><b>⌄</b></button><label class="field line-captain-field"><span>CAPITÃO DA LINE</span><select id="lineCaptainSelect"><option value="">Selecione o capitão</option></select></label><div class="line-member-dropdown" id="lineMemberDropdown" hidden><div class="line-modal-list">'+(members||[]).map(m=>{
      const id=String(m.id);
      const checked=selected.has(id);
      const role=savedRoles.get(id)||normalizeRole(m.funcao);
      return '<div class="line-modal-member"><label class="line-modal-member-pick"><input type="checkbox" name="line_member" value="'+escapeHtml(id)+'" '+(checked?'checked':'')+'><span class="line-modal-member-text"><strong>'+escapeHtml(m.nick||m.nome||"Jogador")+'</strong><small>'+escapeHtml([m.nome&&m.nick&&m.nome!==m.nick?m.nome:"",m.id_jogo?"ID "+m.id_jogo:""].filter(Boolean).join(" · ")||"Membro ativo")+'</small>'+(otherLineByMember.has(id)?'<em class="line-already-assigned">Já está na '+escapeHtml(otherLineByMember.get(id))+'</em>':'')+'</span><span class="line-modal-check">✓</span></label><label class="line-member-role-wrap"><span>FUNÇÃO NA LINE</span><select class="line-member-role" data-member-role="'+escapeHtml(id)+'" '+(checked?'':'disabled')+'><option value="">Selecione</option>'+roleOptions.map(o=>'<option value="'+o+'" '+(role===o?'selected':'')+'>'+o+'</option>').join("")+'</select></label></div>';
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
      const transfers=chosen.map(el=>({id:el.value,member:(members||[]).find(m=>String(m.id)===el.value),from:otherLineByMember.get(el.value)})).filter(x=>x.from);
      if(transfers.length){
        const details=transfers.map(x=>(x.member?.nick||x.member?.nome||"Jogador")+" (atualmente na "+x.from+")").join("\n");
        const accepted=confirm("ATENÇÃO: "+(transfers.length===1?"Este membro já está em outra Line:":"Estes membros já estão em outras Lines:")+"\n\n"+details+"\n\nDeseja transferir "+(transfers.length===1?"este jogador":"esses jogadores")+" para "+line.nome+"? Eles serão removidos da Line anterior.");
        if(!accepted){$("saveLinePlayers").disabled=false;return;}
      }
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
      return '<article class="admin-line-card"><div class="admin-line-card-head"><div><span class="admin-line-kicker">FORMAÇÃO OFICIAL HYDRA 7</span><h3>'+escapeHtml(line.nome)+'</h3></div><span class="admin-line-count">'+players.length+' MEMBRO(S)</span></div><label class="admin-line-logo-upload"><span>CADASTRAR IMAGEM DA LINE</span>'+(line.logo_url?'<img src="'+escapeHtml(line.logo_url)+'" alt="Logo '+escapeHtml(line.nome)+'">':'<span class="admin-line-logo-empty">＋ Nenhuma imagem cadastrada</span>')+'<span class="admin-line-logo-action">📁 ESCOLHER IMAGEM NO NOTEBOOK</span><input type="file" accept="image/jpeg,image/png,image/webp" data-line-logo="'+escapeHtml(line.id)+'"><small data-line-logo-status="'+escapeHtml(line.id)+'">'+(line.logo_url?'Imagem atual salva. Selecione outro arquivo para trocar.':'Clique em “Escolher arquivo” e selecione a logo no computador. JPG, PNG ou WEBP · até 10 MB.')+'</small></label><p class="admin-line-captain">CAPITÃO: <strong>'+escapeHtml(captain?.nick||captain?.nome||"Não definido")+'</strong></p><p class="admin-line-description">'+escapeHtml(line.descricao||"Sem descrição cadastrada.")+'</p>'+targetMarkup+'<div class="admin-line-roster">'+(roster.length?roster.map(p=>'<div class="admin-line-roster-member"><span class="admin-line-avatar">'+escapeHtml(String(p.member.nick||p.member.nome||"HYDRA 7").trim().slice(0,2).toUpperCase())+'</span><span><strong>'+escapeHtml(p.member.nick||p.member.nome||"Jogador")+'</strong><small>'+escapeHtml(p.role||"Função não definida")+'</small></span>'+(p.target!==null?'<span class="admin-line-player-target">'+p.target+' pts</span>':'<span class="admin-line-player-target pending">Meta pendente</span>')+'</div>').join(""):'<p class="admin-line-empty">Nenhum jogador vinculado. Clique em JOGADORES para montar esta equipe.</p>')+'</div><div class="admin-line-actions"><button type="button" class="button button-red" data-players="'+line.id+'">JOGADORES</button><button type="button" class="button button-outline" data-edit="'+line.id+'">EDITAR LINE</button><button type="button" class="button button-outline line-delete" data-delete="'+line.id+'">EXCLUIR</button></div></article>';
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
      $("tableWrap").querySelectorAll("[data-line-logo]").forEach(input=>input.addEventListener("change",async()=>{
        const file=input.files?.[0];if(!file)return;
        const lineId=input.dataset.lineLogo;
        const status=$("tableWrap").querySelector('[data-line-logo-status="'+lineId+'"]');
        if(!/^image\/(jpeg|png|webp)$/.test(file.type)){if(status)status.textContent="Formato inválido. Use JPG, PNG ou WEBP.";input.value="";return;}
        if(file.size>10*1024*1024){if(status)status.textContent="Imagem acima de 10 MB.";input.value="";return;}
        if(status)status.textContent="Enviando logo...";
        input.disabled=true;
        try{
          const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
          const path="lines/"+lineId+"/logo-"+Date.now()+"."+ext;
          const {error:uploadError}=await db.storage.from("campeonatos-f7").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
          if(uploadError)throw uploadError;
          const {data:urlData}=db.storage.from("campeonatos-f7").getPublicUrl(path);
          const {error:updateError}=await db.from("lines_f7").update({logo_url:urlData.publicUrl}).eq("id",lineId);
          if(updateError)throw updateError;
          if(status)status.textContent="Logo salva.";
          await loadRows();
        }catch(err){if(status)status.textContent="Falha no envio: "+(err.message||"erro desconhecido");}
        finally{input.disabled=false;}
      }));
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
      db.from("membros_f7").select("id,nick,nome,id_jogo,funcao").eq("ativo",true).order("nick"),
      db.from("lines_f7").select("id,nome")
    ]);
    if(linkError||memberError||lineError){setMessage("dashboardMessage","Não foi possível carregar os dados da GG: "+(linkError?.message||memberError?.message||lineError?.message),true);return;}
    if(!members?.length){setMessage("dashboardMessage","Não há membros ativos cadastrados para lançar pontuações.",true);return;}
    const editor=$("editor"),now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const dateValue=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    editor.innerHTML='<form id="ggBatchForm"><div class="editor-head"><div><h3>REGISTRAR PONTUAÇÃO DA GG</h3><small class="gg-form-subtitle">Lance somente a pontuação geral de cada jogador na GG inteira. Os registros antigos de sexta e sábado serão mantidos.</small></div><button type="button" id="cancelEdit" class="text-button">FECHAR ×</button></div><div class="gg-batch-controls"><label class="field"><span>DATA DA GG</span><input id="ggDate" type="date" required value="'+dateValue(today)+'"></label></div><label class="gg-search-label"><span>BUSCAR MEMBRO</span><input id="ggMemberSearch" type="search" placeholder="Digite o nick do jogador..."></label><div class="gg-day-help"><strong>GG COMPLETA:</strong> informe uma única pontuação final por jogador, somando o desempenho de toda a GG.</div><div id="ggBatchMembers" class="gg-batch-members"><p class="admin-loading">Carregando membros...</p></div><div class="editor-actions"><button class="button button-red" type="submit">SALVAR PONTUAÇÕES GERAIS</button></div><p id="editorMessage" class="admin-message" role="status"></p></form>';
    editor.hidden=false;editingId=null;
    $("cancelEdit").addEventListener("click",()=>{editor.hidden=true;});
    const dateInput=$("ggDate"),searchInput=$("ggMemberSearch"),membersWrap=$("ggBatchMembers");
    const roster=members.map(m=>{
      const link=(links||[]).find(x=>String(x.membro_id)===String(m.id));
      const line=link?(lines||[]).find(l=>String(l.id)===String(link.line_id)):null;
      const role=link?.funcao||m.funcao||"";
      return {...m,role,lineName:line?.nome||"Sem Line",target:ggTargetForRole(role)};
    });
    async function renderBatchMembers(){
      if(!dateInput.value)return;
      const {data:existing,error}=await db.from("resultados_f7").select("id,membro_id,nick,pontos,data_resultado,descricao").eq("data_resultado",dateInput.value).limit(500);
      if(error){membersWrap.innerHTML='<p class="admin-error">Erro ao consultar pontuações anteriores: '+escapeHtml(error.message)+'</p>';return;}
      const generalRows=(existing||[]).filter(r=>String(r.descricao||"").includes("MODELO: GERAL"));
      membersWrap.innerHTML='<div class="gg-batch-heading"><span>JOGADOR · LINE · FUNÇÃO</span><span>PONTOS GERAIS</span></div>'+roster.map(m=>{
        const current=generalRows.find(r=>String(r.membro_id)===String(m.id));
        return '<div class="gg-batch-row" data-member="'+escapeHtml(m.id)+'" data-existing="'+escapeHtml(current?.id||"")+'" data-role="'+escapeHtml(m.role)+'" data-target="'+escapeHtml(m.target??"")+'" data-nick="'+escapeHtml(m.nick||m.nome||"Jogador")+'" data-line="'+escapeHtml(m.lineName)+'"><div class="gg-batch-player"><strong>'+escapeHtml(m.nick||m.nome||"Jogador")+'</strong><small>ID '+escapeHtml(m.id_jogo||"não informado")+' · '+escapeHtml(m.lineName)+' · '+escapeHtml(m.role||"Função não definida")+'</small></div><label class="gg-batch-input"><input class="gg-points-input" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="'+(current?escapeHtml(current.pontos):"")+'"><small class="gg-net-preview">'+(current?"Pontuação geral já registrada":"Pontuação final da GG inteira")+'</small></label></div>';
      }).join("");
      filterMembers();
    }
    function filterMembers(){
      const term=searchInput.value.trim().toLocaleLowerCase("pt-BR");
      membersWrap.querySelectorAll(".gg-batch-row").forEach(row=>{
        const nick=(row.dataset.nick+" "+row.dataset.line+" "+row.dataset.role).toLocaleLowerCase("pt-BR");
        row.hidden=!!term&&!nick.includes(term);
      });
    }
    dateInput.addEventListener("change",renderBatchMembers);
    searchInput.addEventListener("input",filterMembers);
    $("ggBatchForm").addEventListener("submit",async ev=>{
      ev.preventDefault();
      const submit=ev.currentTarget.querySelector('button[type="submit"]'),message=$("editorMessage");
      if(!dateInput.value){message.textContent="Informe a data da GG.";return;}
      const pending=[...membersWrap.querySelectorAll(".gg-batch-row")].filter(row=>row.querySelector(".gg-points-input").value!=="");
      if(!pending.length){message.textContent="Preencha a pontuação de pelo menos um jogador.";return;}
      const invalid=pending.find(row=>!Number.isFinite(Number(row.querySelector(".gg-points-input").value))||Number(row.querySelector(".gg-points-input").value)<0);
      if(invalid){message.textContent="Confira a pontuação de "+invalid.dataset.nick+".";return;}
      submit.disabled=true;message.textContent="Salvando pontuações gerais...";
      try{
        for(const row of pending){
          const points=Number(row.querySelector(".gg-points-input").value);
          const target=row.dataset.target;
          const description="Line: "+row.dataset.line+" | Função: "+row.dataset.role+" | Meta: "+(target||"N/D")+" pts | GG: "+dateInput.value+" | MODELO: GERAL | META INDIVIDUAL "+(target!==""&&points>=Number(target)?"BATIDA":"NÃO BATIDA");
          const payload={membro_id:row.dataset.member,nick:row.dataset.nick,pontos:points,colocacao:null,data_resultado:dateInput.value,descricao};
          const result=row.dataset.existing?await db.from("resultados_f7").update(payload).eq("id",row.dataset.existing):await db.from("resultados_f7").insert(payload);
          if(result.error)throw new Error("Erro em "+row.dataset.nick+": "+result.error.message);
        }
        setMessage("dashboardMessage","Pontuações gerais da GG salvas para "+pending.length+" membro(s). O histórico antigo foi preservado.");
        await renderResultsManager();
        editor.hidden=true;
      }catch(err){message.textContent=err.message;setMessage("dashboardMessage",err.message,true);submit.disabled=false;}
    });
    await renderBatchMembers();
    editor.scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function renderResultsManager() {
    $("sectionTitle").textContent=sections.resultados.title;
    $("sectionDescription").textContent="Consulte os resultados individuais ou gere um resumo completo de qualquer Line.";
    $("addButton").hidden=false;$("addButton").textContent="+ REGISTRAR GG";$("addButton").setAttribute("aria-label","Registrar resultado da GG");
    $("tableWrap").innerHTML='<p class="admin-loading">Carregando resultados...</p>';
    const [{data,error},{data:lines,error:lineError},{data:links,error:linkError},{data:members,error:memberError}] = await Promise.all([
      db.from("resultados_f7").select("*").order("data_resultado",{ascending:false}).limit(500),
      db.from("lines_f7").select("id,nome"),
      db.from("line_membros_f7").select("line_id,membro_id,funcao"),
      db.from("membros_f7").select("id,nick,nome,id_jogo,ativo")
    ]);
    if(error||lineError||linkError||memberError){$("tableWrap").innerHTML='<p class="admin-error">Erro ao carregar resultados: '+escapeHtml(error?.message||lineError?.message||linkError?.message||memberError?.message)+'</p>';return;}
    const allResults=data||[],allLines=lines||[],allLinks=links||[],activeMembers=(members||[]).filter(m=>m.ativo!==false);
    const dateNow=new Date(),lastFriday=new Date(dateNow.getFullYear(),dateNow.getMonth(),dateNow.getDate());
    lastFriday.setDate(lastFriday.getDate()-(lastFriday.getDay()===5?0:lastFriday.getDay()===6?1:lastFriday.getDay()===0?2:lastFriday.getDay()+2));
    const dateValue=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    const lineOptions=allLines.map(l=>'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>').join("");
    const summaryPanel='<section class="gg-summary-tool"><div class="gg-summary-heading"><div><span>CONSULTA DE DESEMPENHO</span><h3>RESUMO DA LINE</h3><p>Veja a meta, o resultado geral e a pontuação de cada membro.</p></div></div><div class="gg-summary-controls"><label><span>ESCOLHA A LINE</span><select id="ggSummaryLine">'+lineOptions+'</select></label><label><span>SEXTA-FEIRA DA GG</span><input id="ggSummaryDate" type="date" value="'+dateValue(lastFriday)+'"></label><button type="button" class="button button-red" id="ggSearchSummary">BUSCAR RESUMO</button></div><div id="ggSummaryOutput" class="gg-summary-output"><p>Selecione a Line e a data da GG para consultar o resumo.</p></div></section>';
    if(!allResults.length){
      $("tableWrap").innerHTML=summaryPanel+'<div class="empty-state"><h3>NENHUMA GG REGISTRADA</h3><p>Use REGISTRAR GG para lançar as pontuações.</p></div>';
    } else {
      const grouped=new Map();
      allResults.forEach(r=>{
        const desc=String(r.descricao||"");
        const anchor=(desc.match(/GG:\s*(\d{4}-\d{2}-\d{2})/)||[])[1]||r.data_resultado||"Sem data";
        const lineName=(desc.match(/Line:\s*([^|]+)/)||[])[1]?.trim()||"Line não identificada";
        const isGeneral=desc.includes("MODELO: GERAL");
        const key=anchor+"|"+lineName+"|"+(isGeneral?"GERAL":"LEGADO");
        if(!grouped.has(key))grouped.set(key,{anchor,lineName,rows:[],total:0,isGeneral});
        const group=grouped.get(key);group.rows.push(r);group.total+=Number(r.pontos)||0;
      });
      const targetForLine=lineId=>allLinks.filter(x=>String(x.line_id)===String(lineId)).reduce((sum,x)=>sum+(ggTargetForRole(x.funcao)||0),0);
      const cards=[...grouped.values()].sort((a,b)=>b.anchor.localeCompare(a.anchor)).map(group=>{
        const line=allLines.find(l=>l.nome===group.lineName),target=line?targetForLine(line.id):0;
        const hit=target>0&&group.total>=target;
        const rows=group.rows.sort((a,b)=>String(a.data_resultado).localeCompare(String(b.data_resultado))).map(r=>'<div class="gg-result-card"><div class="gg-result-top"><span>'+escapeHtml(r.data_resultado||"Data não informada")+'</span><span class="gg-result-status old">'+(String(r.descricao||"").includes("MODELO: GERAL")?"GG GERAL":(r.data_resultado===group.anchor?"SEXTA":"SÁBADO"))+'</span></div><h3>'+escapeHtml(r.nick||"Jogador")+'</h3><strong class="gg-result-points">'+escapeHtml(r.pontos??"—")+' <small>PTS</small></strong><p>'+escapeHtml(r.descricao||"Sem detalhes cadastrados.")+'</p><div class="row-actions"><button class="danger" data-delete="'+escapeHtml(r.id)+'">EXCLUIR RESULTADO</button></div></div>').join("");
        return '<section class="gg-line-summary"><div class="admin-line-card-head"><div><span class="admin-line-kicker">'+(group.isGeneral?"GG · PONTUAÇÃO GERAL":"GG · HISTÓRICO ANTIGO")+'</span><h3>'+escapeHtml(group.lineName)+'</h3><small>'+escapeHtml(group.anchor)+'</small></div></div><div class="gg-meta-preview"><span>TOTAL DA LINE · META '+(target||"N/D")+' PTS</span><strong>'+group.total+' / '+(target||"—")+' PONTOS · '+(hit?"META BATIDA":"META NÃO BATIDA")+'</strong></div><div class="gg-results-grid">'+rows+'</div></section>';
      }).join("");
      $("tableWrap").innerHTML=summaryPanel+cards;
    }
    $("tableWrap").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>removeRow(b.dataset.delete)));
    $("ggSearchSummary")?.addEventListener("click",async()=>{
      const lineId=$("ggSummaryLine").value,fridayDate=$("ggSummaryDate").value,output=$("ggSummaryOutput");
      const line=allLines.find(l=>String(l.id)===String(lineId));
      if(!line||!fridayDate){output.innerHTML='<p class="admin-error">Selecione uma Line e a sexta-feira da GG.</p>';return;}
      const chosen=new Date(fridayDate+"T12:00:00");
      if(chosen.getDay()!==5){output.innerHTML='<p class="admin-error">A data escolhida precisa ser uma sexta-feira.</p>';return;}
      const saturday=new Date(chosen);saturday.setDate(saturday.getDate()+1);
      const saturdayDate=dateValue(saturday);
      const rosterLinks=allLinks.filter(x=>String(x.line_id)===String(line.id));
      const roster=rosterLinks.map(link=>{
        const member=activeMembers.find(m=>String(m.id)===String(link.membro_id));
        if(!member)return null;
        const role=link.funcao||member.funcao||"";
        return {member,role,target:ggTargetForRole(role)};
      }).filter(Boolean);
      if(!roster.length){output.innerHTML='<p class="admin-error">Essa Line não possui membros ativos vinculados.</p>';return;}
      output.innerHTML='<p class="admin-loading">Buscando pontuações da Line...</p>';
      const ids=roster.map(p=>String(p.member.id));
      const {data:scoreData,error:scoreError}=await db.from("resultados_f7").select("id,membro_id,nick,pontos,data_resultado,descricao").in("membro_id",ids).in("data_resultado",[fridayDate,saturdayDate]).limit(500);
      if(scoreError){output.innerHTML='<p class="admin-error">Não foi possível buscar o resumo: '+escapeHtml(scoreError.message)+'</p>';return;}
      const records=scoreData||[];
      let totalPoints=0,totalTarget=0,completed=0,knownTargets=true;
      const playerRows=roster.map(p=>{
        const fridayRow=records.find(r=>String(r.membro_id)===String(p.member.id)&&r.data_resultado===fridayDate);
        const saturdayRow=records.find(r=>String(r.membro_id)===String(p.member.id)&&r.data_resultado===saturdayDate);
        const fridayPoints=fridayRow?Number(fridayRow.pontos)||0:null;
        const saturdayTotal=saturdayRow?Number(saturdayRow.pontos)||0:null;
        const saturdayNet=saturdayTotal!==null&&fridayPoints!==null?Math.max(0,saturdayTotal-fridayPoints):null;
        const total=saturdayTotal!==null?saturdayTotal:(fridayPoints!==null?fridayPoints:0);
        const hasAny=fridayPoints!==null||saturdayTotal!==null;
        if(hasAny)completed++;
        totalPoints+=total;
        if(p.target===null)knownTargets=false;else totalTarget+=p.target;
        const personalHit=p.target!==null&&total>=p.target;
        return '<div class="gg-summary-player"><div class="gg-summary-player-name"><strong>'+escapeHtml(p.member.nick||p.member.nome||"Jogador")+'</strong><small>'+escapeHtml(p.role||"Função não definida")+' · ID '+escapeHtml(p.member.id_jogo||"não informado")+'</small></div><div class="gg-summary-player-score"><span>SEXTA</span><strong>'+(fridayPoints===null?"—":fridayPoints)+'</strong></div><div class="gg-summary-player-score"><span>SÁBADO</span><strong>'+(saturdayNet===null?"—":saturdayNet)+'</strong></div><div class="gg-summary-player-score"><span>TOTAL</span><strong>'+total+'</strong></div><span class="gg-summary-player-status '+(p.target===null?"pending":personalHit?"hit":"miss")+'">'+(p.target===null?"SEM META":personalHit?"META BATIDA":"META NÃO BATIDA")+'</span></div>';
      }).join("");
      const isComplete=completed===roster.length&&roster.every(p=>records.some(r=>String(r.membro_id)===String(p.member.id)&&r.data_resultado===fridayDate)&&records.some(r=>String(r.membro_id)===String(p.member.id)&&r.data_resultado===saturdayDate));
      const lineHit=knownTargets&&isComplete&&totalPoints>=totalTarget;
      const status=!isComplete?"GG INCOMPLETA":!knownTargets?"META INDEFINIDA":lineHit?"META BATIDA":"META NÃO BATIDA";
      const statusClass=!isComplete||!knownTargets?"pending":lineHit?"hit":"miss";
      output.innerHTML='<div class="gg-summary-overview"><div><span>RESULTADO DA LINE</span><strong>'+totalPoints+' PTS</strong></div><div><span>META DA LINE</span><strong>'+(knownTargets?totalTarget+" PTS":"INDEFINIDA")+'</strong></div><div><span>MEMBROS</span><strong>'+roster.length+'</strong></div><div><span>LANÇAMENTOS</span><strong>'+completed+'/'+roster.length+'</strong></div></div><div class="gg-summary-status '+statusClass+'">'+status+'</div><div class="gg-summary-date">'+escapeHtml(line.nome)+' · '+escapeHtml(fridayDate)+' a '+escapeHtml(saturdayDate)+'</div><div class="gg-summary-player-list">'+playerRows+'</div>';
    });
  }

  async function renderChampionshipManager(){
    $("sectionTitle").textContent="CAMPEONATOS";
    $("sectionDescription").textContent="Crie campeonatos, escolha as Lines participantes, registre colocações e partidas.";
    $("addButton").hidden=false;$("addButton").textContent="+ NOVO CAMPEONATO";
    $("tableWrap").innerHTML='<p class="admin-loading">Carregando campeonatos...</p>';
    const [{data:events,error},{data:lines,lineError}]=await Promise.all([
      db.from("campeonatos_f7").select("*").order("data_inicio",{ascending:false}).limit(100),
      db.from("lines_f7").select("id,nome,logo_url").order("nome")
    ]);
    if(error||lineError){$("tableWrap").innerHTML='<p class="admin-error">Erro ao carregar: '+escapeHtml(error?.message||lineError?.message)+'</p>';return;}
    const allLines=lines||[];
    const lineOpts=allLines.map(l=>'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>').join("");
    $("tableWrap").innerHTML='<section class="champ-create"><h3>NOVO CAMPEONATO</h3><form id="champCreateForm" class="editor-grid"><label class="field"><span>NOME</span><input name="nome" required placeholder="Nome do campeonato"></label><label class="field"><span>FORMATO</span><select name="formato"><option value="nao_eliminatoria">Não eliminatória</option><option value="eliminatoria">Eliminatória</option></select></label><label class="field"><span>DATA DE INÍCIO</span><input name="data_inicio" type="date"></label><label class="field"><span>DATA DE TÉRMINO</span><input name="data_fim" type="date"></label><label class="field"><span>DESCRIÇÃO</span><textarea name="descricao" rows="2"></textarea></label><button class="button button-red" type="submit">CRIAR CAMPEONATO</button></form><p id="champCreateMsg" class="admin-message"></p></section>'+
    ((events||[]).length?(events||[]).map(ev=>'<article class="champ-admin-card" data-champ="'+escapeHtml(ev.id)+'"><div class="champ-admin-head"><div><span class="admin-line-kicker">'+(ev.formato==="eliminatoria"?"CHAVE ELIMINATÓRIA":"FORMATO NÃO ELIMINATÓRIO")+'</span><h3>'+escapeHtml(ev.nome)+'</h3><small>'+escapeHtml([ev.data_inicio,ev.data_fim].filter(Boolean).join(" · ")||"Datas não definidas")+'</small></div><button class="danger" data-champ-delete="'+escapeHtml(ev.id)+'">EXCLUIR</button></div><section class="champ-template-manager"><div><h4>ARTE BASE DO CHAVEAMENTO</h4><p>Escolha a imagem personalizada deste campeonato. Ela será a base visual para posicionar logos e placares.</p></div><label class="champ-template-upload">'+(ev.imagem_modelo_chaveamento_url?'<img src="'+escapeHtml(ev.imagem_modelo_chaveamento_url)+'" alt="Arte base do chaveamento">':'<span class="champ-image-empty">＋<small>Selecionar arte da galeria</small></span>')+'<input type="file" accept="image/jpeg,image/png,image/webp" data-bracket-template><small data-template-status>'+(ev.imagem_modelo_chaveamento_url?'Toque para trocar a arte':'JPG, PNG ou WEBP · até 10 MB')+'</small></label></section><label class="field"><span>LINES PARTICIPANTES</span><select multiple class="champ-line-select" size="5">'+allLines.map(l=>'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>').join("")+'</select><small>Use Ctrl (ou toque, no celular) para selecionar mais de uma Line.</small></label><button class="button button-outline" data-save-lines="'+escapeHtml(ev.id)+'">SALVAR PARTICIPANTES</button><div class="champ-auto-bracket"><label class="field"><span>FASE INICIAL DO CAMPEONATO</span><select data-start-phase><option value="Oitavas de final">Oitavas de final · 16 Lines</option><option value="Quartas de final" selected>Quartas de final · 8 Lines</option><option value="Semifinal">Semifinal · 4 Lines</option><option value="Final">Final · 2 Lines</option></select></label><button type="button" class="button button-red" data-generate-bracket="'+escapeHtml(ev.id)+'">GERAR CHAVEAMENTO AUTOMÁTICO</button><small>Distribui as Lines participantes na fase escolhida e cria as próximas fases vazias, já conectadas.</small></div><div class="champ-participants" id="champParticipants-'+escapeHtml(ev.id)+'">Carregando participantes...</div><div class="champ-matches" id="champMatches-'+escapeHtml(ev.id)+'"></div></article>').join(""):'<div class="empty-state"><h3>NENHUM CAMPEONATO</h3><p>Crie o primeiro campeonato acima.</p></div>');
    $("champCreateForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget),p={nome:f.get("nome"),formato:f.get("formato"),descricao:f.get("descricao")||null,data_inicio:f.get("data_inicio")||null,data_fim:f.get("data_fim")||null};const {error}=await db.from("campeonatos_f7").insert(p);$("champCreateMsg").textContent=error?error.message:"Campeonato criado.";if(!error)renderChampionshipManager();});
    for(const ev of events||[]){
      const card=$("tableWrap").querySelector('[data-champ="'+ev.id+'"]');
      const {data:parts,error:pe}=await db.from("campeonato_lines_f7").select("*").eq("campeonato_id",ev.id);
      if(pe){$("champParticipants-"+ev.id).textContent=pe.message;continue;}
      const selected=(parts||[]).map(p=>String(p.line_id));
      card.querySelectorAll(".champ-line-select option").forEach(o=>o.selected=selected.includes(o.value));
      $("champParticipants-"+ev.id).innerHTML=(parts||[]).length?'<h4>CLASSIFICAÇÃO / PARTICIPANTES</h4><div class="champ-place-list">'+parts.map(p=>'<label class="field"><span>'+escapeHtml(allLines.find(l=>String(l.id)===String(p.line_id))?.nome||"Line")+' · COLOCAÇÃO</span><input type="number" min="1" data-place="'+escapeHtml(p.id)+'" value="'+escapeHtml(p.colocacao??"")+'" placeholder="Ex.: 1"></label>').join("")+'</div><button class="button button-outline" data-save-places="'+ev.id+'">SALVAR COLOCAÇÕES</button>':'<p>Nenhuma Line selecionada ainda.</p>';
      card.querySelector("[data-bracket-template]")?.addEventListener("change",async inputEvent=>{
        const input=inputEvent.currentTarget,file=input.files?.[0];if(!file)return;
        const status=card.querySelector("[data-template-status]");
        if(!/^image\/(jpeg|png|webp)$/.test(file.type)){if(status)status.textContent="Formato inválido. Use JPG, PNG ou WEBP.";input.value="";return;}
        if(file.size>10*1024*1024){if(status)status.textContent="Imagem acima de 10 MB.";input.value="";return;}
        if(status)status.textContent="Enviando arte...";
        input.disabled=true;
        try{
          const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
          const path=ev.id+"/modelo-chaveamento-"+Date.now()+"."+ext;
          const {error:uploadError}=await db.storage.from("campeonatos-f7").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
          if(uploadError)throw uploadError;
          const {data:urlData}=db.storage.from("campeonatos-f7").getPublicUrl(path);
          const {error:updateError}=await db.from("campeonatos_f7").update({imagem_modelo_chaveamento_url:urlData.publicUrl}).eq("id",ev.id);
          if(updateError)throw updateError;
          if(status)status.textContent="Arte salva no campeonato.";
          await renderChampionshipManager();
        }catch(err){if(status)status.textContent="Falha no envio: "+(err.message||"erro desconhecido");}
        finally{input.disabled=false;}
      });
      card.querySelectorAll("[data-stage-upload]").forEach(input=>input.addEventListener("change",async()=>{
        const file=input.files?.[0]; if(!file)return;
        const stage=input.dataset.stageUpload, column=input.dataset.column;
        const status=card.querySelector('[data-upload-status="'+stage+'"]');
        if(!/^image\/(jpeg|png|webp)$/.test(file.type)){if(status)status.textContent="Formato inválido. Use JPG, PNG ou WEBP.";input.value="";return;}
        if(file.size>10*1024*1024){if(status)status.textContent="Imagem acima de 10 MB.";input.value="";return;}
        if(status)status.textContent="Enviando imagem...";
        input.disabled=true;
        try{
          const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
          const path=ev.id+"/"+stage+"-"+Date.now()+"."+ext;
          const {error:uploadError}=await db.storage.from("campeonatos-f7").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
          if(uploadError)throw uploadError;
          const {data:urlData}=db.storage.from("campeonatos-f7").getPublicUrl(path);
          const {error:updateError}=await db.from("campeonatos_f7").update({[column]:urlData.publicUrl}).eq("id",ev.id);
          if(updateError)throw updateError;
          if(status)status.textContent="Imagem salva e publicada.";
          await renderChampionshipManager();
          return;
        }catch(err){if(status)status.textContent="Falha no envio: "+(err.message||"erro desconhecido");}
        finally{input.disabled=false;}
      }));
      card.querySelector('[data-save-lines]').addEventListener("click",async()=>{
        const ids=[...card.querySelectorAll(".champ-line-select option:checked")].map(o=>o.value);
        const {error:delErr}=await db.from("campeonato_lines_f7").delete().eq("campeonato_id",ev.id);
        if(delErr){setMessage("dashboardMessage",delErr.message,true);return;}
        if(ids.length){const {error:insErr}=await db.from("campeonato_lines_f7").insert(ids.map(line_id=>({campeonato_id:ev.id,line_id})));if(insErr){setMessage("dashboardMessage",insErr.message,true);return;}}
        setMessage("dashboardMessage","Lines participantes atualizadas.");renderChampionshipManager();
      });
      card.querySelector('[data-generate-bracket]').addEventListener("click",async()=>{
        const button=card.querySelector('[data-generate-bracket]');
        const start=card.querySelector('[data-start-phase]').value;
        const config={
          "Oitavas de final":{teams:16,phases:["Oitavas de final","Quartas de final","Semifinal","Final"]},
          "Quartas de final":{teams:8,phases:["Quartas de final","Semifinal","Final"]},
          "Semifinal":{teams:4,phases:["Semifinal","Final"]},
          "Final":{teams:2,phases:["Final"]}
        }[start];
        const chosen=(parts||[]).slice();
        if(chosen.length!==config.teams){setMessage("dashboardMessage","Para começar em "+start+", selecione exatamente "+config.teams+" Lines participantes. Atualmente: "+chosen.length+".",true);return;}
        const {data:existing,error:checkError}=await db.from("campeonato_partidas_f7").select("id").eq("campeonato_id",ev.id).limit(1);
        if(checkError){setMessage("dashboardMessage",checkError.message,true);return;}
        if(existing?.length){setMessage("dashboardMessage","Este campeonato já possui partidas. O gerador não vai sobrescrever o chaveamento existente.",true);return;}
        button.disabled=true;button.textContent="GERANDO...";
        try{
          const rounds=[];let count=config.teams/2;
          for(const fase of config.phases){rounds.push({fase,count});count=Math.floor(count/2);}
          const created=[];
          for(let r=0;r<rounds.length;r++){
            const rows=Array.from({length:rounds[r].count},(_,i)=>({
              campeonato_id:ev.id,fase:rounds[r].fase,numero:i+1,
              line_a_id:r===0?chosen[i*2].line_id:null,
              line_b_id:r===0?chosen[i*2+1].line_id:null,status:"agendada"
            }));
            const {data,error}=await db.from("campeonato_partidas_f7").insert(rows).select("id, fase, numero");
            if(error)throw error;
            created.push(data||[]);
          }
          for(let r=0;r<created.length-1;r++){
            for(let i=0;i<created[r].length;i++){
              const target=created[r+1][Math.floor(i/2)];
              const slot=i%2===0?"line_a_id":"line_b_id";
              const {error}=await db.from("campeonato_partidas_f7").update({proxima_partida_id:target.id,vaga_vencedor:slot}).eq("id",created[r][i].id);
              if(error)throw error;
            }
          }
          setMessage("dashboardMessage","Chaveamento criado: "+created.reduce((n,x)=>n+x.length,0)+" partidas, com avanço automático entre as fases.");
          await renderChampionshipManager();
        }catch(err){
          setMessage("dashboardMessage","Falha ao gerar o chaveamento: "+(err.message||"erro desconhecido")+". Confira as partidas antes de tentar novamente.",true);
          button.disabled=false;button.textContent="GERAR CHAVEAMENTO AUTOMÁTICO";
        }
      });
      card.querySelector('[data-save-places]')?.addEventListener("click",async()=>{
        for(const input of card.querySelectorAll("[data-place]")){const v=input.value===""?null:Number(input.value);const {error}=await db.from("campeonato_lines_f7").update({colocacao:v}).eq("id",input.dataset.place);if(error){setMessage("dashboardMessage",error.message,true);return;}}
        setMessage("dashboardMessage","Colocações salvas.");
      });
      card.querySelector('[data-champ-delete]').addEventListener("click",async()=>{if(!confirm("Excluir este campeonato e seus dados?"))return;const {error}=await db.from("campeonatos_f7").delete().eq("id",ev.id);if(error){setMessage("dashboardMessage",error.message,true);return;}renderChampionshipManager();});
      const {data:matches, error:me}=await db.from("campeonato_partidas_f7").select("*").eq("campeonato_id",ev.id).order("fase").order("numero");
      const matchWrap=$("champMatches-"+ev.id);
      if(me){matchWrap.innerHTML='<p class="admin-error">'+escapeHtml(me.message)+'</p>';continue;}
      const participantOpts=(parts||[]).map(p=>{const l=allLines.find(x=>String(x.id)===String(p.line_id));return l?'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>':"";}).join("");
      const bracketLayout=ev.chaveamento_layout||{};
      const bracketMarkers=(matches||[]).map(m=>Object.entries(bracketLayout[String(m.id)]||{}).map(([field,pos])=>{
        const lineId=field==="logo_a"?m.line_a_id:field==="logo_b"?m.line_b_id:field==="champion_logo"?m.vencedor_line_id:null;
        const line=allLines.find(l=>String(l.id)===String(lineId));
        const isLogo=field==="logo_a"||field==="logo_b"||field==="champion_logo";const content=isLogo?(line?.logo_url?'<img src="'+escapeHtml(line.logo_url)+'" alt="">':''):'<b>'+escapeHtml(field==="score_a"?(m.pontos_a??"—"):(m.pontos_b??"—"))+'</b>';
        return '<span class="bracket-layout-marker '+((field.startsWith("logo")||field==="champion_logo")?"logo":"score")+'" data-layout-marker data-match-id="'+escapeHtml(m.id)+'" data-layout-field="'+field+'" style="left:'+Math.max(0,Math.min(100,Number(pos.x)||0))+'%;top:'+Math.max(0,Math.min(100,Number(pos.y)||0))+'%">'+content+(isLogo?"":'<small>'+escapeHtml(pos.label||m.fase+" · "+(field==="score_a"?"PLACAR DA 1ª LINE":"PLACAR DA 2ª LINE"))+'</small>')+'</span>';
      }).join("")).join("");
      const phaseRank=value=>{const v=String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase();return v.includes("quart")?1:v.includes("semi")?2:v==="final"||v.includes("final")?3:4;};
      const orderedMatches=[...(matches||[])].sort((a,b)=>phaseRank(a.fase)-phaseRank(b.fase)||Number(a.numero||0)-Number(b.numero||0));
      const matchOptions=orderedMatches.map(m=>'<option value="'+escapeHtml(m.id)+'">'+escapeHtml(m.fase)+' · Jogo '+escapeHtml(m.numero)+'</option>').join("");
      const layoutEditor=ev.imagem_modelo_chaveamento_url?'<section class="bracket-layout-editor"><h4>POSICIONAR LOGOS E PLACARES NA ARTE</h4><p>Escolha a partida e o elemento. Depois toque no ponto da arte onde ele deve aparecer. Você pode reposicionar quantas vezes precisar.</p><div class="bracket-layout-controls"><label class="field"><span>PARTIDA</span><select id="bracketMatch-'+ev.id+'">'+matchOptions+'</select></label><label class="field"><span>ELEMENTO</span><select id="bracketField-'+ev.id+'"><option value="logo_a">Logo da Line A</option><option value="score_a">Placar A</option><option value="logo_b">Logo da Line B</option><option value="score_b">Placar B</option><option value="champion_logo">Logo do campeão (vencedor da partida final)</option></select></label><label class="field"><span>TAMANHO DA LOGO (%)</span><input id="bracketSlotSize-'+ev.id+'" type="number" min="4" max="25" step="1" value="12"></label></div><button type="button" class="button button-outline" data-clear-layout style="display:block;width:100%;margin:10px 0;background:#7f1d1d;border-color:#ef4444;color:#fff;font-weight:800">🗑 EXCLUIR ELEMENTO SELECIONADO DA ARTE</button><small class="bracket-layout-hint">Para excluir: selecione a logo/placar na imagem e toque no botão vermelho acima. Isso remove somente da arte.</small><div class="bracket-layout-stage" data-bracket-stage><img src="'+escapeHtml(ev.imagem_modelo_chaveamento_url)+'" alt="Modelo do chaveamento">'+bracketMarkers+'</div></section>':'<p class="bracket-layout-hint">Envie primeiro a arte base do chaveamento para configurar onde aparecem as logos e os placares.</p>';
      const creationRouteOptions=orderedMatches.flatMap(x=>[{value:String(x.id)+"|line_a_id",label:x.fase+" · Jogo "+x.numero+" · Equipe 1"},{value:String(x.id)+"|line_b_id",label:x.fase+" · Jogo "+x.numero+" · Equipe 2"}]).map(o=>'<option value="'+escapeHtml(o.value)+'">'+escapeHtml(o.label)+'</option>').join("");
      const creationLineOptions=(parts||[]).map(p=>{const l=allLines.find(x=>String(x.id)===String(p.line_id));return l?'<option value="'+escapeHtml(l.id)+'">'+escapeHtml(l.nome)+'</option>':"";}).join("");
      const matchRows=orderedMatches.map(m=>{
        const lineA=allLines.find(l=>String(l.id)===String(m.line_a_id)),lineB=allLines.find(l=>String(l.id)===String(m.line_b_id));
        const routeOptions=(matches||[]).filter(x=>String(x.id)!==String(m.id)).flatMap(x=>[{value:String(x.id)+"|line_a_id",label:x.fase+" · Jogo "+x.numero+" · Equipe 1"},{value:String(x.id)+"|line_b_id",label:x.fase+" · Jogo "+x.numero+" · Equipe 2"}]).map(o=>'<option value="'+escapeHtml(o.value)+'" '+(String(m.proxima_partida_id||"")+"|"+String(m.vaga_vencedor||"")===o.value?"selected":"")+'>'+escapeHtml(o.label)+'</option>').join("");
        const optionsA=(parts||[]).map(p=>{const l=allLines.find(x=>String(x.id)===String(p.line_id));return l?'<option value="'+escapeHtml(l.id)+'" '+(String(m.line_a_id||"")===String(l.id)?"selected":"")+'>'+escapeHtml(l.nome)+'</option>':"";}).join("");
        const optionsB=(parts||[]).map(p=>{const l=allLines.find(x=>String(x.id)===String(p.line_id));return l?'<option value="'+escapeHtml(l.id)+'" '+(String(m.line_b_id||"")===String(l.id)?"selected":"")+'>'+escapeHtml(l.nome)+'</option>':"";}).join("");
        return '<div class="champ-match-row" data-phase="'+escapeHtml(m.fase)+'"><strong>'+escapeHtml(m.fase)+' · Jogo '+escapeHtml(m.numero)+'</strong><span>'+(lineA?escapeHtml(lineA.nome):"A definir")+' '+escapeHtml(m.pontos_a??"—")+' × '+escapeHtml(m.pontos_b??"—")+' '+(lineB?escapeHtml(lineB.nome):"A definir")+'</span><div class="champ-match-route"><label class="field"><span>EQUIPE 1</span><select data-match-line-a="'+escapeHtml(m.id)+'"><option value="">Escolher equipe</option>'+optionsA+'</select></label><label class="field"><span>EQUIPE 2</span><select data-match-line-b="'+escapeHtml(m.id)+'"><option value="">Escolher equipe</option>'+optionsB+'</select></label><button type="button" class="button button-outline" data-save-match-lines="'+escapeHtml(m.id)+'">SALVAR EQUIPES</button></div>'+(m.vencedor_line_id?'<small>Vencedora: '+escapeHtml(allLines.find(l=>String(l.id)===String(m.vencedor_line_id))?.nome||"Line")+'</small>':"")+'<div class="champ-match-route"><label class="field"><span>SE VENCER, VAI PARA</span><select data-route-destination="'+escapeHtml(m.id)+'"><option value="">Não avançar para outro jogo</option>'+routeOptions+'</select></label><button type="button" class="button button-outline" data-save-route="'+escapeHtml(m.id)+'">SALVAR</button></div>'+(m.line_a_id&&m.line_b_id?'<form class="champ-result-inline" data-match-result="'+escapeHtml(m.id)+'"><label class="field"><span>PLACAR DA EQUIPE 1</span><input name="score_a" type="number" min="0" required value="'+(m.pontos_a??"")+'"></label><label class="field"><span>PLACAR DA EQUIPE 2</span><input name="score_b" type="number" min="0" required value="'+(m.pontos_b??"")+'"></label><button class="button button-red" type="submit">'+(m.status==="finalizada"?"ATUALIZAR RESULTADO":"REGISTRAR RESULTADO")+'</button></form>':'<small>Aguardando as duas Lines serem definidas.</small>')+'</div>';
      }).join("");
      matchWrap.innerHTML='<h4>ETAPAS DO CAMPEONATO</h4><p class="champ-match-help">Escolha uma etapa para cadastrar equipes e resultados. Os vencedores avançam automaticamente para a próxima fase.</p><nav class="champ-phase-filters" aria-label="Filtrar etapa"><button type="button" class="active" data-phase-filter="Quartas">QUARTAS</button><button type="button" data-phase-filter="Semifinal">SEMIFINAL</button><button type="button" data-phase-filter="Final">FINAL</button><button type="button" data-phase-filter="Campeoes">CAMPEÕES</button><button type="button" data-phase-filter="Todas">TODAS</button></nav><div class="champ-phase-content"><form class="champ-match-form" data-match-form="'+ev.id+'"><input name="fase" type="hidden" value="Quartas de final"><label class="field"><span>NÚMERO DO JOGO</span><input name="numero" type="number" min="1" value="'+((matches||[]).length+1)+'"></label><label class="field"><span>EQUIPE 1</span><select name="line_a"><option value="">Escolher Line</option>'+creationLineOptions+'</select></label><label class="field"><span>EQUIPE 2</span><select name="line_b"><option value="">Escolher Line</option>'+creationLineOptions+'</select></label><label class="field"><span>SE VENCER, VAI PARA</span><select name="destination"><option value="">Definir depois</option>'+creationRouteOptions+'</select></label><button class="button button-outline" type="submit">CRIAR PARTIDA MANUAL</button></form><div class="champ-match-list">'+matchRows+'</div></div>'+layoutEditor;
      const participantsPanel=$("champParticipants-"+ev.id);
      if(participantsPanel){card.appendChild(participantsPanel);participantsPanel.hidden=true;}
      const phaseButtons=[...matchWrap.querySelectorAll("[data-phase-filter]")];
      const applyPhaseFilter=phase=>{
        phaseButtons.forEach(button=>button.classList.toggle("active",button.dataset.phaseFilter===phase));
        const phaseInput=matchWrap.querySelector("[data-match-form] input[name=fase]");
        if(phaseInput)phaseInput.value=phase==="Quartas"?"Quartas de final":phase==="Semifinal"?"Semifinal":"Final";
        matchWrap.querySelectorAll(".champ-match-row[data-phase]").forEach(row=>{
          const value=(row.dataset.phase||"").toLocaleLowerCase("pt-BR");
          const visible=phase==="Todas"||(phase==="Quartas"&&value.includes("quart"))||(phase==="Semifinal"&&value.includes("semi"))||(phase==="Final"&&value.includes("final"));
          row.hidden=!visible;
        });
        const form=matchWrap.querySelector("[data-match-form]");if(form)form.hidden=phase==="Campeoes";
        if(participantsPanel)participantsPanel.hidden=phase!=="Campeoes";
        const list=matchWrap.querySelector(".champ-match-list");if(list)list.hidden=phase==="Campeoes";
        const help=matchWrap.querySelector(".champ-match-help");
        if(help)help.textContent=phase==="Campeoes"?"Defina a colocação final das Lines participantes. A vencedora da Final é identificada automaticamente pelo resultado.":"Visualizando: "+(phase==="Todas"?"todas as etapas":phase==="Quartas"?"quartas de final":phase==="Semifinal"?"semifinal":"final")+". Nessa etapa, selecione as equipes e registre os resultados.";
      };
      phaseButtons.forEach(button=>button.addEventListener("click",()=>applyPhaseFilter(button.dataset.phaseFilter)));
      const existingPhases=(matches||[]).map(m=>(m.fase||"").toLocaleLowerCase("pt-BR"));
      const initialPhase=existingPhases.some(x=>x.includes("quart"))?"Quartas":existingPhases.some(x=>x.includes("semi"))?"Semifinal":existingPhases.some(x=>x.includes("final"))?"Final":"Quartas";
      applyPhaseFilter(initialPhase);
      const layoutStage=matchWrap.querySelector("[data-bracket-stage]");
      if(layoutStage){
        const persistLayout=async(nextLayout)=>{
          const {error}=await db.from("campeonatos_f7").update({chaveamento_layout:nextLayout}).eq("id",ev.id);
          if(error){setMessage("dashboardMessage","Não foi possível salvar as posições: "+error.message,true);return false;}
          ev.chaveamento_layout=nextLayout;setMessage("dashboardMessage","Posição salva. O editor continua aberto.");return true;
        };
        const drawMarker=(matchId,field,pos)=>{
          layoutStage.querySelectorAll('[data-layout-marker][data-match-id="'+CSS.escape(String(matchId))+'"][data-layout-field="'+field+'"]').forEach(el=>el.remove());
          const match=(matches||[]).find(m=>String(m.id)===String(matchId));
          const lineId=field==="logo_a"?match?.line_a_id:field==="logo_b"?match?.line_b_id:field==="champion_logo"?match?.vencedor_line_id:null;
          const line=allLines.find(l=>String(l.id)===String(lineId));
          const isLogo=field==="logo_a"||field==="logo_b"||field==="champion_logo";
          const content=isLogo?(line?.logo_url?'<img src="'+escapeHtml(line.logo_url)+'" alt="">':'<b>'+escapeHtml((line?.nome||"?").slice(0,3))+'</b>'):'<b>'+escapeHtml(field==="score_a"?(match?.pontos_a??"—"):(match?.pontos_b??"—"))+'</b>';
          const marker=document.createElement("span");
          marker.className="bracket-layout-marker "+(isLogo?"logo":"score");
          marker.dataset.layoutMarker="";marker.dataset.matchId=String(matchId);marker.dataset.layoutField=field;
          marker.style.left=pos.x+"%";marker.style.top=pos.y+"%";if(isLogo)marker.style.setProperty("--slot-size",Math.max(4,Math.min(25,Number(pos.size)||12))+"%");
          marker.innerHTML=content+(isLogo?"":'<small>'+escapeHtml((match?.fase||"PARTIDA")+" · "+(field==="score_a"?"PLACAR DA 1ª LINE":"PLACAR DA 2ª LINE"))+'</small>');
          layoutStage.appendChild(marker);
        };
        let activeBracketDrag=null;
        const getStagePoint=event=>{
          const image=layoutStage.querySelector(":scope > img"),rect=image.getBoundingClientRect();
          return {
            x:Number(Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)).toFixed(2)),
            y:Number(Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100)).toFixed(2))
          };
        };
        layoutStage.addEventListener("pointerdown",event=>{
          const marker=event.target.closest('[data-layout-marker].logo');
          if(!marker)return;
          event.preventDefault();
          const point=getStagePoint(event);
          activeBracketDrag={marker,matchId:marker.dataset.matchId,field:marker.dataset.layoutField,startX:event.clientX,startY:event.clientY,moved:false};
          marker.setPointerCapture?.(event.pointerId);
          marker.classList.add("dragging");
        });
        layoutStage.addEventListener("pointermove",event=>{
          if(!activeBracketDrag)return;
          const point=getStagePoint(event);
          if(Math.abs(event.clientX-activeBracketDrag.startX)+Math.abs(event.clientY-activeBracketDrag.startY)>2)activeBracketDrag.moved=true;
          activeBracketDrag.marker.style.left=point.x+"%";
          activeBracketDrag.marker.style.top=point.y+"%";
        });
        const finishBracketDrag=async event=>{
          if(!activeBracketDrag)return;
          const drag=activeBracketDrag;activeBracketDrag=null;
          drag.marker.classList.remove("dragging");
          if(!drag.moved)return;
          const point=getStagePoint(event);
          const next=JSON.parse(JSON.stringify(ev.chaveamento_layout||{}));
          if(!next[drag.matchId])next[drag.matchId]={};
          const previous=next[drag.matchId][drag.field]||{};
          next[drag.matchId][drag.field]={...previous,...point};
          if(!await persistLayout(next)){
            drag.marker.style.left=(Number(previous.x)||0)+"%";
            drag.marker.style.top=(Number(previous.y)||0)+"%";
          }
        };
        layoutStage.addEventListener("pointerup",finishBracketDrag);
        layoutStage.addEventListener("pointercancel",finishBracketDrag);
        layoutStage.addEventListener("click",async event=>{
          const clickedMarker=event.target.closest("[data-layout-marker]");
          if(clickedMarker){
            layoutStage.querySelectorAll("[data-layout-marker]").forEach(marker=>{marker.style.outline="";marker.style.outlineOffset="";});
            clickedMarker.style.outline="3px solid #ff4d4f";
            clickedMarker.style.outlineOffset="3px";
            const matchSelect=matchWrap.querySelector("#bracketMatch-"+ev.id),fieldSelect=matchWrap.querySelector("#bracketField-"+ev.id);
            if(matchSelect)matchSelect.value=clickedMarker.dataset.matchId;
            if(fieldSelect)fieldSelect.value=clickedMarker.dataset.layoutField;
            setMessage("dashboardMessage","Logo/elemento selecionado na arte. Toque em EXCLUIR DA ARTE para remover somente esta posição.");
            return;
          }
          const rect=layoutStage.querySelector(":scope > img").getBoundingClientRect();
          const matchId=matchWrap.querySelector("#bracketMatch-"+ev.id).value,field=matchWrap.querySelector("#bracketField-"+ev.id).value;
          if(!matchId){setMessage("dashboardMessage","Cadastre uma partida antes de posicionar elementos.",true);return;}
          const x=Number(Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)).toFixed(2));
          const y=Number(Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100)).toFixed(2));
          const next=JSON.parse(JSON.stringify(ev.chaveamento_layout||{}));if(!next[matchId])next[matchId]={};const size=Number(matchWrap.querySelector("#bracketSlotSize-"+ev.id)?.value)||12;next[matchId][field]={x,y,...((field.startsWith("logo")||field==="champion_logo")?{size:Math.max(4,Math.min(25,size))}:{})};
          if(await persistLayout(next))drawMarker(matchId,field,next[matchId][field]);
        });
        matchWrap.querySelector("[data-clear-layout]")?.addEventListener("click",async()=>{
          const matchId=matchWrap.querySelector("#bracketMatch-"+ev.id).value,field=matchWrap.querySelector("#bracketField-"+ev.id).value;
          const next=JSON.parse(JSON.stringify(ev.chaveamento_layout||{}));
          if(!next[matchId]||!next[matchId][field]){setMessage("dashboardMessage","Não existe elemento nessa posição selecionada.",true);return;}
          if(!confirm("Remover somente este elemento da arte do chaveamento? A logo da Line e os dados da partida serão mantidos."))return;
          delete next[matchId][field];if(!Object.keys(next[matchId]).length)delete next[matchId];
          if(await persistLayout(next)){layoutStage.querySelectorAll('[data-layout-marker][data-match-id="'+CSS.escape(String(matchId))+'"][data-layout-field="'+field+'"]').forEach(el=>el.remove());setMessage("dashboardMessage","Elemento removido somente da arte. Os dados da Line e da partida foram mantidos.");}
        });
      }
      matchWrap.querySelector("[data-match-form]").addEventListener("submit",async e=>{
        e.preventDefault();const f=new FormData(e.currentTarget),a=f.get("line_a")||null,b=f.get("line_b")||null,destination=f.get("destination")||"",route=destination?destination.split("|"):[];
        if(a&&b&&a===b){setMessage("dashboardMessage","Escolha duas Lines diferentes.",true);return;}
        const payload={campeonato_id:ev.id,fase:f.get("fase"),numero:Number(f.get("numero"))||((matches||[]).length+1),line_a_id:a,line_b_id:b,proxima_partida_id:route[0]||null,vaga_vencedor:route[1]||null,status:"agendada"};
        const {error}=await db.from("campeonato_partidas_f7").insert(payload);
        if(error){setMessage("dashboardMessage",error.message,true);return;}
        setMessage("dashboardMessage","Partida cadastrada. Você pode registrar o resultado quando as duas Lines estiverem definidas.");renderChampionshipManager();
      });
      matchWrap.querySelectorAll("[data-save-match-lines]").forEach(button=>button.addEventListener("click",async()=>{
        const matchId=button.dataset.saveMatchLines;
        const lineA=matchWrap.querySelector('[data-match-line-a="'+matchId+'"]').value||null;
        const lineB=matchWrap.querySelector('[data-match-line-b="'+matchId+'"]').value||null;
        if(lineA&&lineB&&lineA===lineB){setMessage("dashboardMessage","Uma Line não pode ocupar os dois lados da mesma partida.",true);return;}
        const {error}=await db.from("campeonato_partidas_f7").update({line_a_id:lineA,line_b_id:lineB}).eq("id",matchId);
        if(error){setMessage("dashboardMessage","Falha ao salvar Lines: "+error.message,true);return;}
        setMessage("dashboardMessage","Lines salvas. As logos já podem aparecer antes da partida.");
        await renderChampionshipManager();
      }));
      matchWrap.querySelectorAll("[data-save-route]").forEach(button=>button.addEventListener("click",async()=>{
        const matchId=button.dataset.saveRoute,destination=matchWrap.querySelector('[data-route-destination="'+matchId+'"]').value,parts=destination?destination.split("|"):[],target=parts[0]||null,slot=parts[1]||null;
        const {error}=await db.from("campeonato_partidas_f7").update({proxima_partida_id:target,vaga_vencedor:target?slot:null}).eq("id",matchId);
        if(error){setMessage("dashboardMessage","Falha ao salvar avanço: "+error.message,true);return;}
        setMessage("dashboardMessage","Avanço configurado.");await renderChampionshipManager();
      }));
      matchWrap.querySelectorAll("[data-match-result]").forEach(form=>form.addEventListener("submit",async e=>{
        e.preventDefault();const matchId=form.dataset.matchResult,m=(matches||[]).find(x=>String(x.id)===String(matchId)),f=new FormData(form),sa=Number(f.get("score_a")),sb=Number(f.get("score_b"));
        if(sa===sb){setMessage("dashboardMessage","Empate: registre o desempate antes de salvar o vencedor.",true);return;}
        const winner=sa>sb?m.line_a_id:m.line_b_id;
        const {error}=await db.from("campeonato_partidas_f7").update({pontos_a:sa,pontos_b:sb,vencedor_line_id:winner,status:"finalizada"}).eq("id",matchId);
        if(error){setMessage("dashboardMessage","Falha ao salvar resultado: "+error.message,true);return;}
        const {data:route}=await db.from("campeonato_partidas_f7").select("proxima_partida_id,vaga_vencedor").eq("id",matchId).maybeSingle();
        if(route?.proxima_partida_id&&route.vaga_vencedor){
          const {error:advanceError}=await db.from("campeonato_partidas_f7").update({[route.vaga_vencedor]:winner,pontos_a:null,pontos_b:null,vencedor_line_id:null,status:"agendada"}).eq("id",route.proxima_partida_id);
          if(advanceError){setMessage("Resultado salvo, mas falhou ao avançar vencedora: "+advanceError.message,true);await renderChampionshipManager();return;}
        }
        setMessage("dashboardMessage","Resultado salvo. Vencedora: "+(allLines.find(l=>String(l.id)===String(winner))?.nome||"Line")+(route?.proxima_partida_id?" e avançou automaticamente.":"."));await renderChampionshipManager();
      }));
    }
  }

  async function loadRows() {
    const s=sections[active];
    if(active==="campeonatos"){await renderChampionshipManager();return;}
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
  let adminRealtimeChannel = null;
  let adminRealtimeTimer = null;
  function startAdminRealtime() {
    if (adminRealtimeChannel) return;
    const watchedTables = ["membros_f7","lines_f7","line_membros_f7","inscricoes_f7","resultados_f7","campeonatos_f7","campeonato_lines_f7","campeonato_partidas_f7","noticias_f7","advertencias_f7"];
    adminRealtimeChannel = db.channel("hydra7-admin-live-updates")
      .on("postgres_changes", { event: "*", schema: "public" }, payload => {
        if (!watchedTables.includes(payload.table)) return;
        clearTimeout(adminRealtimeTimer);
        adminRealtimeTimer = setTimeout(() => {
          // Do not replace a form while an administrator is editing a record or arranging a bracket.
          if (document.querySelector(".line-modal-backdrop, .admin-editor-backdrop, .editor-modal")) return;
          loadRows();
        }, 450);
      })
      .subscribe();
  }

  async function showDashboard(user) {
    const {data:admin,error}=await db.from("admins_f7").select("nome").eq("user_id",user.id).maybeSingle();
    if(error || !admin){await db.auth.signOut();setMessage("loginMessage","Esta conta não está autorizada como administradora.",true);return;}
    $("loginPanel").hidden=true;$("dashboard").hidden=false;
    $("welcome").textContent="Bem-vindo(a), "+(admin.nome||user.email)+".";
    renderTabs();await loadRows();startAdminRealtime();
  }
  $("loginForm").dataset.loginReady = "true";
  $("loginForm").addEventListener("submit",async ev=>{
    ev.preventDefault();setMessage("loginMessage","Verificando acesso...");
    const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if(error){setMessage("loginMessage","Não foi possível entrar: "+error.message,true);return;}
    await showDashboard(data.user);
  });
  $("addButton").addEventListener("click",()=>active==="campeonatos"?$("champCreateForm")?.scrollIntoView({behavior:"smooth",block:"center"}):openEditor());
  $("logoutButton").addEventListener("click",async()=>{await db.auth.signOut();$("dashboard").hidden=true;$("loginPanel").hidden=false;$("password").value="";});
  db.auth.getSession().then(({data})=>{if(data.session)showDashboard(data.session.user);});
})();