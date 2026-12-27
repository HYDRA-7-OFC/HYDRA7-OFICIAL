/* Painel exclusivo de inscrições HYDRA 7 */
(() => {
  const $ = id => document.getElementById(id);
  if (!window.F7_SUPABASE_URL || !window.F7_SUPABASE_KEY || !window.supabase) {
    $("loginMessage").textContent = "Não foi possível carregar a configuração do Supabase.";
    return;
  }
  const db = window.supabase.createClient(window.F7_SUPABASE_URL, window.F7_SUPABASE_KEY);
  let filter = "Pendente";
  let rows = [];
  let siteMembers = [];
  let searchTerm = "";
  let roleFilter = "";
  let selectionMode = false;
  const selectedIds = new Set();
  const esc = value => String(value ?? "—").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const pretty = value => value === true ? "Sim" : value === false ? "Não" : (value ?? "—");
  const formatSubmittedAt = value => {
    if (!value) return "Data não registrada";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Data não registrada";
    return date.toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit", hour12:false });
  };
  const normalizeSearch = value => String(value ?? "").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const roleKey = value => {
    const v=normalizeSearch(value);
    if(v.includes("cura")) return "cura";
    if(v.includes("gas")) return "gas";
    if(v.includes("rush")) return "rush";
    if(v.includes("suporte")) return "suporte";
    return v;
  };
  const message = (value,bad=false) => { $("dashboardMessage").textContent=value; $("dashboardMessage").classList.toggle("error",bad); };
  let applicationsRealtimeChannel = null;
  let applicationsRealtimeTimer = null;
  function startApplicationsRealtime() {
    if (applicationsRealtimeChannel) return;
    applicationsRealtimeChannel = db.channel("hydra7-inscricoes-live-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "inscricoes_f7" }, () => {
        clearTimeout(applicationsRealtimeTimer);
        applicationsRealtimeTimer = setTimeout(() => load(), 400);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "membros_f7" }, () => {
        clearTimeout(applicationsRealtimeTimer);
        applicationsRealtimeTimer = setTimeout(() => load(), 400);
      })
      .subscribe();
  }
  async function authorize(user) {
    const {data,error}=await db.from("admins_f7").select("nome").eq("user_id",user.id).maybeSingle();
    if(error || !data) {
      await db.auth.signOut();
      $("loginMessage").textContent="Esta conta não está autorizada como administradora.";
      return;
    }
    $("loginPanel").hidden=true;
    $("dashboard").hidden=false;
    $("welcome").textContent="Bem-vindo(a), "+(data.nome || user.email)+".";
    await load();
    startApplicationsRealtime();
  }
  async function exportHydraBackup() {
    const button=$("exportBackupButton");
    button.disabled=true;
    const area=$("backupDownloadArea");
    area.hidden=true;
    area.replaceChildren();
    message("Preparando backup do banco antigo...");
    const tables=[
      "inscricoes_f7",
      "membros_f7",
      "lines_f7",
      "line_membros_f7",
      "resultados_f7",
      "campeonatos_f7",
      "campeonato_lines_f7",
      "campeonato_partidas_f7",
      "noticias_f7",
      "advertencias_f7"
    ];
    try {
      const backup={project:"HYDRA 7",exported_at:new Date().toISOString(),tables:{},unavailable_tables:[]};
      for(const table of tables) {
        message("Exportando tabela "+table+"...");
        const records=[];
        const pageSize=500;
        let missingTable=false;
        for(let offset=0;;offset+=pageSize) {
          const {data,error}=await db.from(table).select("*").range(offset,offset+pageSize-1);
          if(error) {
            const missing=error.code==="PGRST205" || /Could not find the table .* in the schema cache/i.test(error.message||"");
            if(missing && offset===0) {
              missingTable=true;
              backup.unavailable_tables.push({table,reason:error.message});
              break;
            }
            throw new Error("Tabela "+table+": "+error.message);
          }
          const batch=data||[];
          records.push(...batch);
          if(batch.length<pageSize) break;
        }
        if(!missingTable) backup.tables[table]=records;
        message(missingTable
          ? "Tabela "+table+" não existe no banco. Continuando..."
          : "Tabela "+table+": "+records.length+" registros. Continuando...");
      }
      const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json;charset=utf-8"});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;
      link.download="backup-hydra7-"+new Date().toISOString().slice(0,10)+".json";
      link.textContent="BAIXAR ARQUIVO DE BACKUP";
      link.className="button button-red";
      link.style.display="inline-block";
      link.style.margin="12px 0";
      area.replaceChildren();
      const note=document.createElement("p");
      const total=Object.values(backup.tables).reduce((sum,items)=>sum+items.length,0);
      note.textContent=backup.unavailable_tables.length
        ? "Backup parcial. Algumas tabelas não foram encontradas; confira o relatório antes de migrar."
        : "Backup completo. Toque no link abaixo para baixar.";
      area.append(note,link);
      area.hidden=false;
      message("Backup gerado: "+total+" registros em "+Object.keys(backup.tables).length+" tabelas. Tabelas ausentes: "+backup.unavailable_tables.length+".");
    } catch(error) {
      message("Backup interrompido. Nenhum arquivo foi liberado porque houve erro: "+error.message,true);
    } finally {
      button.disabled=false;
    }
  }
  window.exportHydraBackup = exportHydraBackup;
  const backupButton = $("exportBackupButton");
  if (backupButton) {
    backupButton.addEventListener("click", () => {
      message("Clique recebido. Iniciando leitura do banco antigo...");
      exportHydraBackup().catch(error => message("Falha ao iniciar backup: " + (error.message || error), true));
    });
  }
  async function load() {
    $("applications").innerHTML='<p class="admin-loading">Carregando inscrições...</p>';
    const [{data,error},{data:members,error:membersError}]=await Promise.all([
      db.from("inscricoes_f7").select("*").order("id",{ascending:false}).limit(200),
      db.from("membros_f7").select("id,nick,id_jogo,ativo")
    ]);
    if(error) {
      $("applications").innerHTML='<p class="admin-error">Erro ao carregar: '+esc(error.message)+'</p>';
      return;
    }
    rows=data||[];
    siteMembers=membersError ? [] : (members||[]);
    render();
  }
  const normalizedStatus = value => String(value || "Pendente").trim().toLowerCase();
  function render() {
    const matchingSiteMember = r => siteMembers.find(m=>
      (r.jogador_id && m.id_jogo && String(m.id_jogo)===String(r.jogador_id)) ||
      (m.nick && normalizeSearch(m.nick)===normalizeSearch(r.nick))
    );
    const isAlreadyAdded = r => {
      const member=matchingSiteMember(r);
      return !!member && member.ativo!==false;
    };
    const isRemovedFromSite = r => {
      const member=matchingSiteMember(r);
      return normalizedStatus(r.status)==="removido" || (!!member && member.ativo===false);
    };
    const baseVisible=filter==="AguardandoAdicao"
      ? rows.filter(r=>normalizedStatus(r.status)==="aprovado" && !isAlreadyAdded(r))
      : filter==="Removido"
        ? rows.filter(r=>normalizedStatus(r.status)==="removido" || (isRemovedFromSite(r) && normalizedStatus(r.status)!=="aprovado"))
        : filter==="Aprovado"
          ? rows.filter(r=>normalizedStatus(r.status)==="aprovado" && isAlreadyAdded(r))
          : rows.filter(r=>normalizedStatus(r.status)===normalizedStatus(filter));
    const term=normalizeSearch(searchTerm);
    const visible=baseVisible.filter(r=>{
      const textMatch=!term||normalizeSearch(r.nick).includes(term)||normalizeSearch(r.nome_completo).includes(term)||normalizeSearch(r.jogador_id).includes(term);
      const roleMatch=!roleFilter||roleKey(r.funcao)===roleFilter;
      return textMatch&&roleMatch;
    });
    const countPending=rows.filter(r=>(r.status||"Pendente")==="Pendente").length;
    const countApproved=rows.filter(r=>normalizedStatus(r.status)==="aprovado" && isAlreadyAdded(r)).length;
    const countRejected=rows.filter(r=>r.status==="Reprovado").length;
    const stats='<div class="admin-stats"><div class="admin-stat"><span>Total recebidas</span><strong>'+rows.length+'</strong></div><div class="admin-stat pending"><span>Pendentes</span><strong>'+countPending+'</strong></div><div class="admin-stat approved"><span>Aprovadas</span><strong>'+countApproved+'</strong></div><div class="admin-stat rejected"><span>Reprovadas</span><strong>'+countRejected+'</strong></div></div>';
    const selectionTools='<div class="application-selection-tools">'+(filter==="AguardandoAdicao" ? '<label class="application-select-all"><input type="checkbox" id="selectAllApplications"> Selecionar todas desta aba</label><button type="button" id="deleteSelectedApplications" class="button button-red" '+(selectedIds.size?"":"disabled")+'>EXCLUIR SELECIONADAS</button>' : '<button type="button" id="toggleSelection" class="button button-outline">'+(selectionMode?"CANCELAR SELEÇÃO":"SELECIONAR")+'</button>'+(selectionMode?'<label class="application-select-all"><input type="checkbox" id="selectAllApplications"> Selecionar todas desta aba</label><button type="button" id="deleteSelectedApplications" class="button button-red" '+(selectedIds.size?"":"disabled")+'>EXCLUIR SELECIONADAS ('+selectedIds.size+')</button>':""))+'</div>';
    const tools='<div class="member-tools application-tools"><label><span>PROCURAR POR NICK, NOME OU ID DO FREE FIRE</span><input id="applicationSearch" type="search" value="'+esc(searchTerm)+'" placeholder="Digite o nick, nome ou ID do jogador"></label><label><span>FILTRAR POR FUNÇÃO</span><select id="applicationRole"><option value="">Todas as funções</option><option value="cura" '+(roleFilter==="cura"?'selected':'')+'>Cura</option><option value="gas" '+(roleFilter==="gas"?'selected':'')+'>Gás</option><option value="rush" '+(roleFilter==="rush"?'selected':'')+'>Rush</option><option value="suporte" '+(roleFilter==="suporte"?'selected':'')+'>Suporte</option></select></label></div>';
    if(!visible.length) {
      $("applications").innerHTML=stats+selectionTools+tools+'<div class="empty-state"><h3>NENHUMA INSCRIÇÃO</h3><p>Não há candidatos com esta busca, função ou categoria.</p></div>';
      $("applicationSearch").addEventListener("input",e=>{const pos=e.target.selectionStart;searchTerm=e.target.value;render();const next=$("applicationSearch");next.focus();next.setSelectionRange(pos,pos);});
      $("applicationRole").addEventListener("change",e=>{roleFilter=e.target.value;render();});
      bindSelectionControls([]);
      return;
    }
    const fields=[
      ["nome_completo","Nome completo"],["nick","Nick"],["jogador_id","ID do jogador"],["idade","Idade"],["nivel_conta","Nível"],["cidade","Cidade"],["whatsapp","WhatsApp"],["funcao","Função"],["patente","Patente"],["disponibilidade_guerras","Disponibilidade"],["atividade","Atividade"],["acompanha_grupo","Acompanha grupo"],["line_organizada","Line organizada"],["status","Status"]
    ];
    $("applications").innerHTML=stats+selectionTools+tools+visible.map((r,i)=>{
      const alreadyAdded=isAlreadyAdded(r);
      const canRestore=normalizedStatus(r.status)==="aprovado" || normalizedStatus(r.status)==="removido";
      const addButton=canRestore ? (alreadyAdded?'<span class="application-status">JÁ NO SITE</span>':'<button data-add-member="'+esc(r.id)+'">'+(normalizedStatus(r.status)==="removido"?'RESTAURAR NO SITE':'ADICIONAR AO SITE')+'</button>') : "";
      const whatsappDigits=String(r.whatsapp||"").replace(/\D/g,"");
      const whatsappNumber=whatsappDigits ? (whatsappDigits.startsWith("55") ? whatsappDigits : "55"+whatsappDigits) : "";
      const approvalMessage="Olá, "+(r.nick||"jogador")+"! Sua inscrição na HYDRA 7 foi aprovada! Seja bem-vindo(a) à família HYDRA 7. Em breve passaremos as próximas orientações. HONRA. UNIÃO. GUERRA.";
      const whatsappButton=whatsappNumber && normalizedStatus(r.status)==="aprovado" ? '<a class="whatsapp-button" href="https://api.whatsapp.com/send?phone='+whatsappNumber+'&text='+encodeURIComponent(approvalMessage)+'" target="_blank" rel="noopener noreferrer">ENVIAR APROVAÇÃO PELO WHATSAPP</a>' : "";
      return '<article class="application-card"><div class="application-top"><div>'+(selectionMode?'<label class="application-select"><input type="checkbox" data-select-application="'+esc(r.id)+'" '+(selectedIds.has(String(r.id))?"checked":"")+'><span>SELECIONAR</span></label>':"")+'<p class="public-meta">INSCRIÇÃO #'+esc(r.id)+'</p>'+(normalizedStatus(r.status)==="pendente" ? '<p class="application-submitted">ENVIADA EM: '+esc(formatSubmittedAt(r.criado_em))+'</p>' : '')+'<h3>'+esc(r.nick)+'</h3>'+(r.nome_completo?'<p class="application-realname">'+esc(r.nome_completo)+'</p>':'')+'<p class="application-status">'+esc(r.status||"Pendente")+'</p></div><div class="row-actions">'+whatsappButton+'<button data-detail="'+i+'">VER DETALHES</button>'+(normalizedStatus(r.status)==="aprovado"||normalizedStatus(r.status)==="reprovado"?'':'<button data-approve="'+esc(r.id)+'">APROVAR</button><button data-reject="'+esc(r.id)+'">REPROVAR</button>')+addButton+'<button class="danger" data-delete="'+esc(r.id)+'">EXCLUIR</button></div></div><div class="application-details" id="details-'+i+'" hidden>'+fields.map(([key,label])=>'<div><b>'+label+'</b><span>'+esc(pretty(r[key]))+'</span></div>').join("")+'</div></article>';
    }).join("");
    $("applicationSearch").addEventListener("input",e=>{const pos=e.target.selectionStart;searchTerm=e.target.value;render();const next=$("applicationSearch");next.focus();next.setSelectionRange(pos,pos);});
    $("applicationRole").addEventListener("change",e=>{roleFilter=e.target.value;render();});
    bindSelectionControls(visible);
    $("applications").querySelectorAll("[data-detail]").forEach(b=>b.addEventListener("click",()=>{const el=$("details-"+b.dataset.detail);el.hidden=!el.hidden;b.textContent=el.hidden?"VER DETALHES":"OCULTAR DETALHES";}));
    $("applications").querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",()=>setStatus(b.dataset.approve,"Aprovado")));
    $("applications").querySelectorAll("[data-reject]").forEach(b=>b.addEventListener("click",()=>setStatus(b.dataset.reject,"Reprovado")));
    $("applications").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>remove(b.dataset.delete)));
    $("applications").querySelectorAll("[data-add-member]").forEach(b=>b.addEventListener("click",()=>addMemberToSite(b.dataset.addMember)));
  }
  function bindSelectionControls(visible) {
    const toggle=$("toggleSelection");
    if(toggle) toggle.addEventListener("click",()=>{
      selectionMode=!selectionMode;
      if(!selectionMode) selectedIds.clear();
      render();
    });
    const selectAll=$("selectAllApplications");
    if(selectAll) {
      selectAll.checked=visible.length>0 && visible.every(r=>selectedIds.has(String(r.id)));
      selectAll.addEventListener("change",()=>{
        visible.forEach(r=>selectAll.checked?selectedIds.add(String(r.id)):selectedIds.delete(String(r.id)));
        render();
      });
    }
    $("applications").querySelectorAll("[data-select-application]").forEach(input=>input.addEventListener("change",()=>{
      input.checked?selectedIds.add(String(input.dataset.selectApplication)):selectedIds.delete(String(input.dataset.selectApplication));
      render();
    }));
    const deleteButton=$("deleteSelectedApplications");
    if(deleteButton) deleteButton.addEventListener("click",async()=>{
      // Lê também os checkboxes atuais para não depender de estado antigo após trocar de aba/filtro.
      const checkedIds=[...$("applications").querySelectorAll("[data-select-application]:checked")]
        .map(input=>String(input.dataset.selectApplication));
      const ids=[...new Set([...checkedIds,...selectedIds])];
      if(!ids.length) {
        message("Selecione pelo menos uma inscrição para excluir.",true);
        return;
      }
      if(!confirm("Excluir definitivamente "+ids.length+" inscrição(ões) selecionada(s)? Esta ação não pode ser desfeita.")) return;
      deleteButton.disabled=true;
      message("Excluindo "+ids.length+" inscrição(ões)...");
      const {data:deleted,error}=await db.from("inscricoes_f7").delete().in("id",ids).select("id");
      if(error) {
        message("Não foi possível excluir as inscrições: "+error.message,true);
        deleteButton.disabled=false;
        return;
      }
      const deletedCount=(deleted||[]).length;
      if(deletedCount!==ids.length) {
        const remaining=ids.length-deletedCount;
        message(deletedCount+" inscrição(ões) excluída(s). "+remaining+" não foram apagadas. Verifique a permissão DELETE da tabela inscricoes_f7 no Supabase.",true);
        selectedIds.clear();
        selectionMode=false;
        await load();
        return;
      }
      selectedIds.clear();
      selectionMode=false;
      message(deletedCount+" inscrição(ões) excluída(s) com sucesso.");
      await load();
    });
  }
  async function setStatus(id,status) {
    const {error}=await db.from("inscricoes_f7").update({status}).eq("id",id);
    if(error){message(error.message,true);return;}
    message("Inscrição marcada como "+status+".");
    await load();
  }
  async function addMemberToSite(id) {
    const applicant=rows.find(r=>String(r.id)===String(id));
    if(!applicant || !["aprovado","removido"].includes(normalizedStatus(applicant.status))) return;
    const wasRemoved=normalizedStatus(applicant.status)==="removido";
    const payload={nome:applicant.nome_completo||applicant.nick,nick:applicant.nick,id_jogo:applicant.jogador_id||null,patente:applicant.patente||null,funcao:applicant.funcao||null,ativo:true};
    // Se o jogador já existe no histórico do elenco, mas foi desativado, reativa o mesmo registro.
    const previousMember=siteMembers.find(m=>
      (applicant.jogador_id && m.id_jogo && String(m.id_jogo)===String(applicant.jogador_id)) ||
      (m.nick && normalizeSearch(m.nick)===normalizeSearch(applicant.nick))
    );
    if(previousMember && previousMember.ativo!==false) {
      message("Este jogador já está cadastrado e ativo no site.",true);
      return;
    }
    let error;
    if(previousMember) {
      ({error}=await db.from("membros_f7").update(payload).eq("id",previousMember.id));
    } else {
      ({error}=await db.from("membros_f7").insert(payload));
    }
    if(error){message("Não foi possível adicionar o membro: "+error.message,true);return;}
    if(wasRemoved) {
      const {error:statusError}=await db.from("inscricoes_f7").update({status:"Aprovado"}).eq("id",applicant.id);
      if(statusError){message("Membro restaurado no site, mas não foi possível atualizar o status da inscrição: "+statusError.message,true);await load();return;}
    }
    message(previousMember ? applicant.nick+" foi reativado no elenco do site!" : applicant.nick+" foi adicionado à lista oficial de membros!");
    await load();
  }
  async function remove(id) {
    const applicant=rows.find(r=>String(r.id)===String(id));
    if(!applicant) return;
    const linkedMember=siteMembers.find(m=>
      (applicant.jogador_id && m.id_jogo && String(m.id_jogo)===String(applicant.jogador_id)) ||
      (!applicant.jogador_id && m.nick && normalizeSearch(m.nick)===normalizeSearch(applicant.nick))
    );
    const warning=linkedMember && linkedMember.ativo!==false
      ? "Esta inscrição está vinculada a um membro do site. Ao excluir, ele também será removido do elenco público (o histórico será preservado). Continuar?"
      : "Deseja excluir esta inscrição definitivamente?";
    if(!confirm(warning)) return;
    if(linkedMember && linkedMember.ativo!==false) {
      const {error:memberError}=await db.from("membros_f7").update({ativo:false}).eq("id",linkedMember.id);
      if(memberError){message("Não foi possível remover o membro do site: "+memberError.message,true);return;}
    }
    const {error}=await db.from("inscricoes_f7").delete().eq("id",id);
    if(error){message("O membro foi removido do elenco, mas a inscrição não foi excluída: "+error.message,true);await load();return;}
    message(linkedMember?"Inscrição excluída e membro removido do site.":"Inscrição excluída.");
    await load();
  }
  $("loginForm").addEventListener("submit",async ev=>{
    ev.preventDefault();
    $("loginMessage").textContent="Verificando acesso...";
    const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if(error){$("loginMessage").textContent="Não foi possível entrar: "+error.message;return;}
    await authorize(data.user);
  });
  $("logoutButton").addEventListener("click",async()=>{await db.auth.signOut();$("dashboard").hidden=true;$("loginPanel").hidden=false;$("password").value="";});
  $("refreshButton").addEventListener("click",load);
  const pushButton=$("enablePushButton");
  if(pushButton) {
    window.OneSignalDeferred=window.OneSignalDeferred||[];
    window.OneSignalDeferred.push(async function(OneSignal){
      try {
        if(OneSignal.User.PushSubscription.optedIn) {
          pushButton.textContent="NOTIFICAÇÕES ATIVADAS";
          pushButton.disabled=true;
          await OneSignal.User.addTag("f7_admin","true");
        } else {
          pushButton.textContent="ATIVAR NOTIFICAÇÕES NESTE CELULAR";
          pushButton.disabled=false;
        }
      } catch(err) {
        pushButton.disabled=false;
      }
    });
    pushButton.addEventListener("click",()=>{
      pushButton.disabled=true;
      window.OneSignalDeferred.push(async function(OneSignal){
        try {
          const permissionGranted=await OneSignal.Notifications.requestPermission();
          if(!permissionGranted) {
            message("A permissão de notificações não foi concedida. Confira as permissões do Chrome.",true);
            pushButton.disabled=false;
            return;
          }
          await OneSignal.User.PushSubscription.optIn();
          if(OneSignal.User.PushSubscription.optedIn) {
            await OneSignal.User.addTag("f7_admin","true");
            message("Notificações ativadas neste dispositivo!");
            pushButton.textContent="NOTIFICAÇÕES ATIVADAS";
            pushButton.disabled=true;
          } else {
            message("O OneSignal ainda não confirmou a inscrição. Aguarde alguns segundos e atualize a página.",true);
            pushButton.disabled=false;
          }
        } catch(err) {
          message("Não foi possível ativar as notificações: "+(err.message||err),true);
          pushButton.disabled=false;
        }
      });
    });
  }
  document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;selectedIds.clear();selectionMode=filter==="AguardandoAdicao";document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));render();}));
  db.auth.getSession().then(({data})=>{if(data.session)authorize(data.session.user);});
})();