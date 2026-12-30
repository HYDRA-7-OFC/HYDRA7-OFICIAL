(() => {
  const root = window.supabase;
  if (!root || !window.F7_SUPABASE_URL || !window.F7_SUPABASE_KEY) return;
  const db = root.createClient(window.F7_SUPABASE_URL, window.F7_SUPABASE_KEY);
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const empty = (id, title, msg) => { const el=$(id); if(el) el.innerHTML='<div class="empty-state"><span class="empty-icon">✦</span><h3>'+esc(title)+'</h3><p>'+esc(msg)+'</p></div>'; };
  const card = (title, meta, desc, extra="") => '<article class="public-card">'+extra+'<h3>'+esc(title)+'</h3>'+(meta?'<p class="public-meta">'+esc(meta)+'</p>':'')+(desc?'<p>'+esc(desc)+'</p>':'')+'</article>';
  const normalizeSearch = value => String(value ?? "").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const roleKey = value => {
    const v=normalizeSearch(value);
    if(v.includes("cura")) return "cura";
    if(v.includes("gas")) return "gas";
    if(v.includes("rush")) return "rush";
    if(v.includes("suporte")) return "suporte";
    return v;
  };
  async function loadMembers(){
    const {data,error}=await db.from("membros_f7").select("id,nome,nick,id_jogo,patente,funcao,ativo").eq("ativo",true).limit(200);
    if(error){const count=$("activeMemberCount");if(count)count.textContent="CONTAGEM INDISPONÍVEL";empty("publicMembers","ELENCO INDISPONÍVEL","Não foi possível carregar os membros agora.");return;}
    const count=$("activeMemberCount");if(count){const result=await db.from("membros_f7").select("id",{count:"exact",head:true}).eq("ativo",true);count.textContent=result.error?"TOTAL DE MEMBROS ATIVOS INDISPONÍVEL":(result.count??data?.length??0)+" MEMBROS ATIVOS";}
    if(!data?.length){empty("publicMembers","ELENCO EM ORGANIZAÇÃO","Os integrantes oficiais da HYDRA 7 serão apresentados aqui.");return;}
    const search=$("publicMemberSearch"), role=$("publicMemberRole");
    let showAllMembers=false;
    const render=()=>{
      const term=normalizeSearch(search?.value||"");
      const selected=role?.value||"";
      const filtered=data.filter(m=>{
        const nick=normalizeSearch(m.nick||"");
        const name=normalizeSearch(m.nome||"");
        const matchesText=!term||nick.includes(term)||name.includes(term);
        const matchesRole=!selected||roleKey(m.funcao)===selected;
        return matchesText&&matchesRole;
      });
      const container=$("publicMembers");
      if(!filtered.length){
        container.innerHTML='<div class="empty-state"><h3>NENHUM JOGADOR ENCONTRADO</h3><p>Tente outro trecho do nick ou altere o filtro de função.</p></div>';
        return;
      }
      const isMobile=window.matchMedia("(max-width: 600px)").matches;
      const filtering=!!term||!!selected;
      const visible=isMobile&&!showAllMembers&&!filtering?filtered.slice(0,4):filtered;
      container.innerHTML=visible.map((m,i)=>{
        const nick=m.nick||m.nome||"Jogador HYDRA 7";
        const initials=String(nick).trim().split(/\\s+/).slice(0,2).map(part=>part[0]||"").join("").toUpperCase();
        return '<article class="member-card"><div class="member-card-head"><span class="member-number">HYDRA 7 / '+String(i+1).padStart(2,"0")+'</span><span class="member-status"><i></i> ATIVO</span></div><div class="member-avatar">'+esc(initials||"HYDRA 7")+'</div><div class="member-identity"><p class="member-kicker">INTEGRANTE OFICIAL</p><h3>'+esc(nick)+'</h3>'+(m.nome&&m.nick&&m.nome!==m.nick?'<p class="member-realname">'+esc(m.nome)+'</p>':'')+'</div><div class="member-divider"></div><div class="member-tags">'+(m.funcao?'<span class="member-tag role-tag">'+esc(m.funcao)+'</span>':'')+(m.patente?'<span class="member-tag">'+esc(m.patente)+'</span>':'')+'</div>'+(m.id_jogo?'<p class="member-game-id">ID FREE FIRE <strong>'+esc(m.id_jogo)+'</strong></p>':'')+'<span class="member-watermark">HYDRA 7</span></article>';
      }).join("");
      if(isMobile&&!filtering&&filtered.length>4){
        const button=document.createElement("button");
        button.type="button";
        button.className="members-expand-button";
        button.textContent=showAllMembers?"MOSTRAR MENOS":"VER TODOS OS "+filtered.length+" MEMBROS";
        button.addEventListener("click",()=>{showAllMembers=!showAllMembers;render();});
        container.appendChild(button);
      }
    };
    search?.addEventListener("input",()=>{showAllMembers=false;render();});
    role?.addEventListener("change",()=>{showAllMembers=false;render();});
    render();
  }
  async function loadLines(){
    const {data:lines,error}=await db.from("lines_f7").select("id,nome,descricao,ativa,logo_url").eq("ativa",true).limit(50);
    if(error){empty("publicLines","LINES INDISPONÍVEIS","Não foi possível carregar as Lines: "+error.message);return;}
    if(!lines?.length){empty("publicLines","LINES EM ORGANIZAÇÃO","As formações da HYDRA 7 serão apresentadas aqui.");return;}
    const [{data:links,error:linksError},{data:members,error:membersError}]=await Promise.all([
      db.from("line_membros_f7").select("line_id,membro_id,funcao"),
      db.from("membros_f7").select("id,nick,nome,funcao").eq("ativo",true)
    ]);
    if(linksError||membersError){empty("publicLines","LINES INDISPONÍVEIS","Não foi possível carregar os integrantes: "+(linksError?.message||membersError?.message));return;}
    const html=lines.map(line=>{
      const lineLinks=(links||[]).filter(x=>String(x.line_id)===String(line.id));
      const roster=lineLinks.map(link=>{
        const member=(members||[]).find(m=>String(m.id)===String(link.membro_id));
        if(!member)return null;
        const role=link.funcao||member.funcao||"";
        const key=roleKey(role);
        const targets={rush:125,cura:70,gas:70,suporte:70};
        return {name:member.nick||member.nome||"Jogador",role,target:targets[key]??null};
      }).filter(Boolean);
      const allTargetsKnown=roster.length>0&&roster.every(player=>player.target!==null);
      const lineTarget=allTargetsKnown?roster.reduce((sum,player)=>sum+player.target,0):null;
      const rosterHtml=roster.length
        ? '<div class="public-line-roster">'+roster.map(player=>'<div class="public-line-player"><span>'+esc(player.name)+'</span><div class="public-line-player-info">'+(player.role?'<strong>'+esc(player.role)+'</strong>':'<strong>FUNÇÃO NÃO DEFINIDA</strong>')+(player.target!==null?'<small>Meta: '+player.target+' pts</small>':'<small class="target-pending">Meta pendente</small>')+'</div></div>').join("")+'</div>'
        : '<p class="public-line-empty">Line em formação</p>';
      const targetHtml=allTargetsKnown?'<p class="public-line-target">META TOTAL DA LINE <strong>'+lineTarget+' PONTOS</strong></p>':'<p class="public-line-target target-pending">META DA LINE PENDENTE: confira as funções dos integrantes.</p>';
      return '<article class="public-card public-line-card"><div class="public-card-mark">HYDRA 7</div>'+(line.logo_url?'<img class="public-line-logo" src="'+esc(line.logo_url)+'" alt="Logo '+esc(line.nome)+'" loading="lazy">':'')+'<h3>'+esc(line.nome)+'</h3>'+rosterHtml+targetHtml+(line.descricao?'<p>'+esc(line.descricao)+'</p>':'')+'</article>';
    }).join("");
    $("publicLines").innerHTML=html;
  }
  async function loadResults(){
    const resultsEl=$("publicResults");
    resultsEl.classList.remove("public-grid");
    resultsEl.classList.add("public-gg-grid");
    const [{data:members,error:memberError},{data:results,error:resultError},{data:links,error:linkError},{data:lines,error:lineError}]=await Promise.all([
      db.from("membros_f7").select("id,nome,nick,id_jogo,funcao,ativo").eq("ativo",true).limit(200),
      db.from("resultados_f7").select("id,membro_id,nick,pontos,data_resultado,descricao").order("data_resultado",{ascending:false}).limit(500),
      db.from("line_membros_f7").select("membro_id,line_id,funcao"),
      db.from("lines_f7").select("id,nome")
    ]);
    if(memberError||resultError||linkError||lineError){
      empty("publicResults","RESULTADOS INDISPONÍVEIS","Não foi possível carregar as pontuações individuais.");
    } else {
      const rows=results||[];
      const generalRows=rows.filter(r=>String(r.descricao||"").includes("MODELO: GERAL"));
      const anchors=generalRows.map(r=>r.data_resultado).filter(Boolean).sort();
      const anchor=anchors.length?anchors[anchors.length-1]:null;
      if(!members?.length){
        empty("publicResults","ELENCO INDISPONÍVEL","Não foi possível localizar os membros ativos.");
      } else if(!anchor){
        const legacyAnchors=rows.map(r=>(String(r.descricao||"").match(/GG:\s*(\d{4}-\d{2}-\d{2})/)||[])[1]).filter(Boolean).sort();
        const legacyAnchor=legacyAnchors.length?legacyAnchors[legacyAnchors.length-1]:null;
        if(!legacyAnchor){
          empty("publicResults","PRÓXIMA GG","As pontuações individuais aparecerão aqui após o primeiro registro.");
        } else {
          const saturdayDate=(()=>{const d=new Date(legacyAnchor+"T12:00:00");d.setDate(d.getDate()+1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");})();
          const cycleRows=rows.filter(r=>(String(r.descricao||"").match(/GG:\s*(\d{4}-\d{2}-\d{2})/)||[])[1]===legacyAnchor);
          const scoreFor=(member,day)=>{const found=cycleRows.find(r=>(String(r.membro_id)===String(member.id)||(!r.membro_id&&normalizeSearch(r.nick)===normalizeSearch(member.nick||member.nome)))&&r.data_resultado===day);return found?Number(found.pontos)||0:null;};
          resultsEl.innerHTML=members.map((m,i)=>{
            const link=(links||[]).find(x=>String(x.membro_id)===String(m.id)),line=(lines||[]).find(x=>String(x.id)===String(link?.line_id));
            const friday=scoreFor(m,legacyAnchor),saturdayTotal=scoreFor(m,saturdayDate),saturday=saturdayTotal===null?null:Math.max(0,saturdayTotal-(friday||0)),total=saturdayTotal===null?(friday??0):saturdayTotal;
            const nick=m.nick||m.nome||"Jogador HYDRA 7",role=link?.funcao||m.funcao||"Não definida";
            return '<article class="public-gg-card"><div class="public-gg-head"><span>HYDRA 7 / '+String(i+1).padStart(2,"0")+'</span><span class="public-gg-cycle">GG '+esc(legacyAnchor.split("-").reverse().join("/"))+'</span></div><h3>'+esc(nick)+'</h3><div class="public-gg-info"><span><small>ID FREE FIRE</small><strong>'+esc(m.id_jogo||"Não informado")+'</strong></span><span><small>FUNÇÃO</small><strong>'+esc(role)+'</strong></span>'+(line?'<span><small>LINE</small><strong>'+esc(line.nome)+'</strong></span>':'')+'</div><div class="public-gg-total"><span>PONTUAÇÃO TOTAL DA GG</span><strong>'+total+' PTS</strong></div></article>';
          }).join("");
        }
      } else {
        const cycleRows=generalRows.filter(r=>r.data_resultado===anchor);
        const scoreFor=member=>cycleRows.find(r=>(String(r.membro_id)===String(member.id)||(!r.membro_id&&normalizeSearch(r.nick)===normalizeSearch(member.nick||member.nome))));
        resultsEl.innerHTML=members.map((m,i)=>{
          const link=(links||[]).find(x=>String(x.membro_id)===String(m.id)),line=(lines||[]).find(x=>String(x.id)===String(link?.line_id));
          const score=scoreFor(m),nick=m.nick||m.nome||"Jogador HYDRA 7",role=link?.funcao||m.funcao||"Não definida";
          return '<article class="public-gg-card"><div class="public-gg-head"><span>HYDRA 7 / '+String(i+1).padStart(2,"0")+'</span><span class="public-gg-cycle">GG '+esc(anchor.split("-").reverse().join("/"))+'</span></div><h3>'+esc(nick)+'</h3><div class="public-gg-info"><span><small>ID FREE FIRE</small><strong>'+esc(m.id_jogo||"Não informado")+'</strong></span><span><small>FUNÇÃO</small><strong>'+esc(role)+'</strong></span>'+(line?'<span><small>LINE</small><strong>'+esc(line.nome)+'</strong></span>':'')+'</div><div class="public-gg-total"><span>PONTUAÇÃO GERAL DA GG</span><strong>'+(score?Number(score.pontos)||0:"PENDENTE")+(score?' PTS':'')+'</strong></div></article>';
        }).join("");
      }
    }
    const {data:champ,error:champError}=await db.from("campeonatos_f7").select("id,nome,colocacao,descricao,data_inicio,data_fim,imagem_modelo_chaveamento_url,chaveamento_layout,imagem_chaveamento_url,imagem_semifinal_url,imagem_final_url,imagem_campeao_url").order("data_inicio",{ascending:false}).limit(20);
    if(champError){empty("publicChampionships","CAMPEONATOS","Não foi possível carregar os campeonatos.");return;}
    if(!champ?.length){empty("publicChampionships","CAMPEONATOS","As campanhas da HYDRA 7 aparecerão aqui.");return;}
    const [{data:bracketMatches,error:bracketError},{data:bracketLines,error:bracketLinesError}]=await Promise.all([
      db.from("campeonato_partidas_f7").select("*").in("campeonato_id",champ.map(c=>c.id)),
      db.from("lines_f7").select("id,nome,logo_url")
    ]);
    const bracketMatchesSafe=bracketError?[]:(bracketMatches||[]);
    const bracketLinesSafe=bracketLinesError?[]:(bracketLines||[]);
    $("publicChampionships").innerHTML='<h3 class="public-subheading">CAMPEONATOS</h3>'+champ.map(c=>{
      
      const matches=bracketMatchesSafe.filter(m=>String(m.campeonato_id)===String(c.id));
      const linesById=id=>bracketLinesSafe.find(l=>String(l.id)===String(id));
      const overlays=matches.map(m=>Object.entries(c.chaveamento_layout?.[String(m.id)]||{}).map(([field,pos])=>{
        const line=field==="logo_a"?linesById(m.line_a_id):field==="logo_b"?linesById(m.line_b_id):null;
        const isLogo=field==="logo_a"||field==="logo_b";
        const content=isLogo?(line?.logo_url?'<img src="'+esc(line.logo_url)+'" alt="'+esc(line.nome)+'" loading="lazy">':''):'<strong>'+esc(field==="score_a"?(m.pontos_a??"—"):(m.pontos_b??"—"))+'</strong>';
        return '<span class="public-bracket-overlay '+(isLogo?"logo":"score")+'" title="'+esc(pos.label||"")+'" aria-label="'+esc(pos.label||"Espaço do chaveamento")+'" style="left:'+Math.max(0,Math.min(100,Number(pos.x)||0))+'%;top:'+Math.max(0,Math.min(100,Number(pos.y)||0))+'%;--slot-size:'+Math.max(4,Math.min(25,Number(pos.size)||12))+'%">'+content+'</span>';
      }).join("")).join("");
      const liveBracket=c.imagem_modelo_chaveamento_url?'<figure class="public-champ-image public-bracket-live"><div class="public-bracket-stage"><img src="'+esc(c.imagem_modelo_chaveamento_url)+'" alt="Chaveamento '+esc(c.nome)+'" loading="lazy">'+overlays+'</div><figcaption>CHAVEAMENTO ATUALIZADO</figcaption></figure>':"";
      return card(c.nome,c.colocacao||"",[c.descricao,c.data_inicio? "Início: "+c.data_inicio:"",c.data_fim?"Término: "+c.data_fim:""].filter(Boolean).join(" • "),liveBracket);
    }).join("");
  }
  async function loadNews(){
    const {data,error}=await db.from("noticias_f7").select("id,titulo,imagem_url,criado_em").eq("publicado",true).order("criado_em",{ascending:false}).limit(30);
    if(error){empty("publicNews","NOTÍCIAS INDISPONÍVEIS","Não foi possível carregar as notícias.");return;}
    if(!data?.length){empty("publicNews","NENHUMA NOTÍCIA PUBLICADA","As novidades oficiais da HYDRA 7 serão apresentadas aqui.");return;}
    $("publicNews").innerHTML=data.map(n=>{
      const href="noticia.html?id="+encodeURIComponent(n.id);
      const poster=n.imagem_url
        ? '<img class="news-poster-image" src="'+esc(n.imagem_url)+'" alt="Pôster: '+esc(n.titulo)+'" loading="lazy">'
        : '<div class="news-poster-placeholder"><span>HYDRA <b>7</b></span><strong>'+esc(n.titulo)+'</strong><small>NOTÍCIA OFICIAL</small></div>';
      return '<a class="news-poster-link" href="'+href+'" aria-label="Abrir notícia: '+esc(n.titulo)+'">'+poster+'</a>';
    }).join("");
    $("publicNews").classList.add("news-poster-grid");
  }
  let publicRealtimeTimer = null;
  const publicRealtimeChannel = db.channel("hydra7-public-site-live-updates")
    .on("postgres_changes", { event: "*", schema: "public" }, payload => {
      const publicTables = ["membros_f7","lines_f7","line_membros_f7","resultados_f7","campeonatos_f7","campeonato_lines_f7","campeonato_partidas_f7","noticias_f7"];
      if (!publicTables.includes(payload.table)) return;
      clearTimeout(publicRealtimeTimer);
      publicRealtimeTimer = setTimeout(() => {
        if (["membros_f7","line_membros_f7"].includes(payload.table)) loadMembers();
        if (["lines_f7","line_membros_f7","membros_f7"].includes(payload.table)) loadLines();
        if (["resultados_f7","membros_f7","line_membros_f7","lines_f7","campeonatos_f7","campeonato_lines_f7","campeonato_partidas_f7"].includes(payload.table)) loadResults();
        if (payload.table === "noticias_f7") loadNews();
      }, 350);
    })
    .subscribe();
  Promise.all([loadMembers(),loadLines(),loadResults(),loadNews()]);
})();