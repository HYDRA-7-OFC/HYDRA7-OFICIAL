(() => {
  const root=window.supabase;
  const target=document.getElementById("newsArticle");
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const showState=(title,message)=>{target.innerHTML='<div class="news-article-state"><h1>'+esc(title)+'</h1><p>'+esc(message)+'</p></div>';};
  const id=new URLSearchParams(window.location.search).get("id");
  if(!id){showState("NOTÍCIA NÃO ENCONTRADA","O endereço não contém o identificador da publicação.");return;}
  if(!root||!window.F7_SUPABASE_URL||!window.F7_SUPABASE_KEY){showState("ERRO AO CARREGAR","Não foi possível iniciar a conexão com as notícias da HYDRA 7.");return;}
  const db=root.createClient(window.F7_SUPABASE_URL,window.F7_SUPABASE_KEY);
  async function loadNewsArticle(){
    const {data,error}=await db.from("noticias_f7").select("id,titulo,conteudo,imagem_url,criado_em").eq("id",id).eq("publicado",true).maybeSingle();
    if(error||!data){showState("NOTÍCIA INDISPONÍVEL","Essa publicação pode ter sido removida ou não está mais disponível.");return;}
    const date=data.criado_em?new Date(data.criado_em).toLocaleDateString("pt-BR",{day:"2-digit",month:"long",year:"numeric"}):"PUBLICAÇÃO OFICIAL";
    const cover=data.imagem_url
      ? '<img class="news-article-cover" src="'+esc(data.imagem_url)+'" alt="Pôster: '+esc(data.titulo)+'">'
      : '<div class="news-article-placeholder"><span>HYDRA <b>7</b></span><strong>'+esc(data.titulo)+'</strong></div>';
    document.title=String(data.titulo||"NOTÍCIA")+" | HYDRA 7";
    const description=document.querySelector('meta[name="description"]');
    if(description) description.setAttribute("content",String(data.conteudo||"Notícia oficial da HYDRA 7.").slice(0,155));
    target.innerHTML='<article class="news-article-shell">'+cover+'<div class="news-article-content"><p class="news-article-kicker">CENTRAL DE NOTÍCIAS · HYDRA 7</p><h1>'+esc(data.titulo)+'</h1><p class="news-article-date">'+esc(date)+'</p><div class="news-article-divider"></div><div class="news-article-body"></div><div class="news-article-divider"></div><p class="news-article-signature">HYDRA 7 · HONRA, UNIÃO E SUPERAÇÃO.</p></div></article>';
    target.querySelector(".news-article-body").textContent=String(data.conteudo||"Esta publicação não possui conteúdo adicional.");
  }
  let newsRealtimeTimer=null;
  db.channel("hydra7-news-detail-live-updates")
    .on("postgres_changes",{event:"*",schema:"public",table:"noticias_f7"},payload=>{
      if(payload.new?.id && String(payload.new.id)!==String(id)) return;
      if(payload.old?.id && String(payload.old.id)!==String(id)) return;
      clearTimeout(newsRealtimeTimer);
      newsRealtimeTimer=setTimeout(()=>loadNewsArticle().catch(()=>showState("ERRO AO CARREGAR","Ocorreu um problema ao atualizar esta notícia.")),300);
    }).subscribe();
  loadNewsArticle().catch(()=>showState("ERRO AO CARREGAR","Ocorreu um problema ao abrir esta notícia. Tente novamente."));
})();