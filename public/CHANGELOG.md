# Novidades do Nas Quadras

Registro das mudanças no app e no site a partir da versão 1.0. A versão mais recente fica no topo.

## 1.51 — 23/12/2026
- **Vídeo no TikTok e no X (pelo Buffer):** corrige o erro "Video could not be read from its URL". O app agora envia o arquivo direto ao Buffer.
- A chave do Buffer precisa da permissão de enviar arquivos. Se faltar, o app avisa para criar uma chave nova.

## 1.50 — 23/12/2026
- **TikTok no app:** novo destino "TikTok" no Ao vivo, para publicar na hora ou agendar. Ele envia o vídeo pelo Buffer, com o texto do post como legenda e até 5 hashtags.
- O TikTok só aceita post com vídeo e se desmarca sozinho depois de cada envio, para a cobertura não ir parar lá sem querer.
- **Página nasquadras.online/tiktok:** o endereço para a bio e para o fim dos vídeos. Mostra a coluna mais recente primeiro, depois coberturas, podcast, blog, entrevistas e newsletter.

## 1.49 — 22/12/2026
- Acessos nas listas do app: cada cobertura e cada texto publicado do blog mostram quantos acessos de leitores tiveram; cada coluna mostra quantos cliques o site levou para o Jornal do Brasil.
- O contador ignora robôs e as suas próprias visitas: o "Ver site ↗" do app marca o aparelho para não contar (ou abra o site com ?nao-contar). Antes do contador, vale a estimativa da Cloudflare.

## 1.48 — 22/12/2026
- **Proteção contra aba antiga:** se o artigo mudou depois que você abriu o editor (em outra aba, em outro aparelho ou pelo Google Docs), o app avisa e não grava por cima.

## 1.47 — 22/12/2026
- **Tabelas no Blog:** tabela colada do Google Docs ou do Word agora fica como tabela, no editor e no site. Dá para corrigir o texto direto nas células. No celular, ela rola de lado.
- **Linha separadora:** novo botão "—" na barra do editor. A linha embaixo dos títulos do Google Docs também é mantida ao colar.
- "Título 1" do Google Docs passa a entrar como intertítulo; antes virava texto comum em negrito.

## 1.46 — 22/12/2026
- **Agendar no Blog:** novo botão "⏰ Agendar" no editor de artigos. Escolha a data e a hora, e o texto entra no site sozinho. Até lá ele fica como rascunho e pode ser editado.
- Dá para mudar o horário, cancelar ou publicar antes. Os agendados aparecem no topo da lista do Blog, com o horário.
- Com a opção de divulgar marcada, o app avisa no Threads e no Bluesky na hora da publicação. Se a divulgação falhar, o artigo entra no ar do mesmo jeito e o aviso aparece em "Últimos posts".

## 1.45 — 20/12/2026
- Ajuda do fio no X: o botão **?** na barra da cobertura explica o passo a passo do dia do jogo, o custo por post e a configuração das chaves.
- As novidades e as ajudas agora mostram listas numeradas e tabelas.

## 1.44 — 20/12/2026
- Fio da cobertura também no X: com a cobertura ativa e o X marcado, cada post vai direto pela API do X respondendo ao anterior (antes saía solto pelo Buffer).
- Novo botão "🔗 Continuar fio no X" na barra da cobertura: cole o link do último post da abertura agendada no Buffer e o app continua o fio a partir dele.
- No fio direto do X vão texto e até 4 fotos; vídeo ainda não. Fora da cobertura, o X segue pelo Buffer.
- O histórico mostra o link do post no X.

## 1.43 — 17/12/2026
- Coberturas: novo "Enquadramento da capa". Depois de escolher a foto, arraste o retângulo (ou toque na foto) para escolher a parte que aparece no site, com prévia de como fica nos cartões e na lista do Início.

## 1.42 — 15/12/2026
- Novo atalho "🎯 Lances livres" nos jogos vinculados (LNB e FIBA): convertidos/tentados e aproveitamento de cada time.

## 1.41 — 15/12/2026
- Novo atalho "🔄 Erros" nos jogos vinculados (LNB e FIBA): total de erros (turnovers) de cada time, com quem mais errou em cada lado.

## 1.40 — 14/12/2026
- O app agora pode ser instalado no iPhone como aplicativo: no Safari, Compartilhar → Adicionar à Tela de Início.
- Ícone do app com o seu avatar.
- Manifesto do app (nome, cores e abertura em tela cheia).
- Tela "Sem conexão" quando o app é aberto sem internet; ela recarrega sozinha quando o sinal volta.
- Aviso amarelo no topo quando o sinal cai com o app aberto.

## 1.39 — 10/12/2026

- **Avatar do Pedro** (o desenho feito por um amigo) no site:
  - **Cabeçalho:** ao lado do título "Nas Quadras", no lugar da bolinha laranja.
  - **Assinatura:** ao lado do nome nos textos do blog ("Por Pedro Rodrigues") e nas coberturas ("Cobertura de Pedro Rodrigues"). O nome leva para a página Sobre.
  - **Sobre:** o desenho inteiro, em destaque no topo da página.
- O avatar também entrou nos dados de autor que o Google lê nos textos do blog.

## 1.38 — 07/12/2026

- **Marcadores** no Blog, nas Coberturas, na Coluna JB e no Podcast:
  - **Assuntos:** Flamengo, Botafogo e NBB. Um item pode ter vários.
  - **Ano:** sai sozinho da data de publicação (2026, e em 2027 os itens novos ganham "2027").
  - Os itens que já existiam foram marcados automaticamente pelo título e pelo texto. Os itens novos são marcados sozinhos uma vez (a cada hora; coberturas depois de encerradas), e dá para corrigir no app.
- **No site:** os marcadores aparecem em cada texto, cobertura, coluna e episódio. Cada um leva a uma página com tudo daquele assunto ou ano (**/marcador/flamengo**, **/marcador/2026**…), com filtro por tipo. A página **/marcadores** reúne todos, com link no rodapé.
- **No app:** marcadores no formulário do Blog (sugeridos pelo título enquanto você escreve) e na edição de cada cobertura. Na Coluna e no Podcast, um toque no marcador da lista já salva.
- A categoria única do Blog (NBB, NBA, Opinião…) continua como antes.

## 1.37 — 07/12/2026

- **Google Analytics 4** (G-GW8VKLJ8NL) em todas as páginas do nasquadras.online, ao lado do Cloudflare Web Analytics.
  - As páginas abertas pelo endereço do app não são medidas, como já acontecia com a Cloudflare.
  - Google Signals e personalização de anúncios desligados.
- **Política de privacidade atualizada** (7/12/2026): explica o uso do Google Analytics, os cookies de medição e como recusar.

## 1.37 — 06/12/2026

- **Nova capa no Início do site:** logo abaixo da apresentação, o item mais recente do site aparece em destaque grande, com mais três itens recentes ao lado (no celular, abaixo). Entram na mesma fila, do mais novo para o mais antigo, coberturas, colunas, textos do blog e episódios do podcast; cada item mostra o tipo, a data e, nas coberturas, o placar.
- A cobertura que está ao vivo continua com o destaque próprio no topo e não se repete na capa.
- As seções Coberturas, Coluna, Blog e as caixas laterais continuam abaixo da capa, como antes.

## 1.36 — 06/12/2026

- **Nova aba Coberturas no app**, ao lado de Ao vivo. Lista todas as coberturas (com capa, data, número de posts e placar) e abre uma tela de edição para cada uma:
  - **Dados do jogo:** título, times, placar, período e situação (ao vivo/encerrada). O endereço da página não muda, então os links já compartilhados continuam valendo.
  - **Capa:** todas as fotos da cobertura numa grade grande. Um toque troca a capa, e a capa atual fica destacada.
  - **Posts:** corrigir o texto, tirar uma foto ou vídeo do post ou apagar o post. As mudanças valem só para o site; nas redes o post continua como foi publicado.
  - **Apagar cobertura:** remove a página e os posts do site, com confirmação. Não deixa apagar a cobertura que está em andamento.
- Se a foto da capa sai da cobertura (post apagado ou foto retirada), a capa passa sozinha para outra foto.
- No Ao vivo, o link "Página e capa" virou dois: **Página ↗** e **Editar cobertura**, que leva direto para a edição.
- Com mais uma aba, a barra de abas do app rola para o lado em telas estreitas.

## 1.35 — 29/11/2026

- **Página do blog não "pula" mais ao carregar** (melhora o CLS do Core Web Vitals, apontado pela Cloudflare):
  - A foto de capa já nasce com largura e altura reservadas: o app lê as dimensões do arquivo e guarda para as próximas vezes.
  - O lugar do botão "Mais opções" da barra de compartilhar já vem reservado.
- **Endereço único para leitores:** quem abrir uma página do site pelo endereço do app sem estar logado é levado para o nasquadras.online.
- **Suas visitas pelo app saem da audiência:** as páginas abertas pelo app.nasquadras.online (você conferindo, editando ou escolhendo capa) não entram mais no Cloudflare Web Analytics.

## 1.34 — 23/11/2026

- Os botões de compartilhar viraram **ícones redondos** com o símbolo de cada plataforma (X, Threads, Facebook, e-mail, link e compartilhamento do celular). Passando o mouse, aparece o nome; ao copiar o link, o ícone fica verde e aparece "Link copiado".

## 1.33 — 23/11/2026

- **Botões de compartilhar** nos textos do blog (no topo e no fim do texto) e nas páginas das coberturas (abaixo do placar): **X** (com "via @prr2008"), **Threads**, **Facebook**, **E-mail** e **Copiar link**.
- No celular aparece também **Mais opções…**, que abre o compartilhamento do próprio aparelho (WhatsApp, Telegram, Mensagens etc.).

## 1.32 — 17/11/2026

- **Skill "Nas Quadras" da Alexa ligada ao app** (endereço nasquadras.online/alexa):
  - "Alexa, abre Nas Quadras" lê os resultados da noite anterior do NBB e da NBA, com o cestinha de cada jogo.
  - Também entende pedidos como "Alexa, pergunta ao Nas Quadras como foi a NBA" e "Alexa, pergunta ao Nas Quadras como foi o Flamengo".
  - No app Alexa e no Echo Show, o resumo aparece também por escrito.
- **Segurança exigida pela Amazon:** cada pedido tem a assinatura, o certificado, o horário e o ID da skill conferidos antes da resposta. Pedidos que não passam recebem erro e nada é lido.
- O modelo de conversa (frases, ligas e times) está em `alexa/interaction-model.pt-BR.json`.

## 1.31 — 16/11/2026

- O item **Coluna** do menu do site passou a se chamar **Coluna JB**.

## 1.30 — 16/11/2026

- **"Minhas redes" na página Sobre:** botões para Threads, Bluesky, X, Instagram, YouTube, Mastodon, newsletter (Substack), podcast e RSS. O link do Mastodon vem da conta conectada ao app. Os links usam rel="me", que confirma no Mastodon que o site é seu.
- **Instagram** (@prr2008) também entrou no rodapé de todas as páginas.

## 1.29 — 15/11/2026

- **Resumo da noite anterior (NBB e NBA)**, base da skill da Alexa e do atalho da Siri. Às 6h (Brasília) fica pronto o resumo da véspera: placar de cada jogo, com vencedor, prorrogação, mando e cestinha.
  - Página **nasquadras.online/resultados**, com os placares em cartões.
  - **nasquadras.online/briefing.txt**: o texto para o atalho da Siri ler em voz alta.
  - **nasquadras.online/briefing.json**: o feed no formato do Resumo de Notícias da Alexa.
- **NBB:** como a LNB só mostra os jogos do dia, o app guarda os resultados a cada 10 minutos, das 11h às 3h, e lê o cestinha quando o jogo termina. Só entram jogos do NBB.
- **NBA:** placares da ESPN pela data do jogo. Os times são chamados pela cidade ("Denver venceu New Orleans"), menos os de Los Angeles ("Lakers", "Clippers"). Na voz da Alexa, nomes em inglês saem com pronúncia em inglês.

## 1.28 — 15/11/2026

- **Política de privacidade** (nasquadras.online/privacidade) e **Termos de uso** (nasquadras.online/termos), com links no rodapé do site. Explicam, de acordo com a LGPD, o que o site, o app, a futura skill da Alexa e o atalho da Siri coletam: quase nada, sem cookies de rastreamento. Essas páginas são exigidas pela Amazon para publicar a skill.

## 1.27 — 14/11/2026

- **📋 Líderes** agora inclui também **roubos de bola** e **tocos**. Ordem: pontos, rebotes, assistências, roubos, tocos e erros.

## 1.26 — 14/11/2026

- **Novo atalho 📋 Líderes** (LNB e LSA): mostra o líder de cada time em **pontos, rebotes, assistências e erros (turnovers)**, numa linha por time. Exemplo: "FLA — Pts: Yago Santos 26 · Reb: Ruan Miranda 10 · Ast: Yago Santos e Luis Montero 4 · Erros: Alexey Borges e Sammie Freeman 3". Quando há empate no topo, os nomes aparecem juntos.

## 1.25 — 14/11/2026

- **Liga Sul-Americana (FIBA) no Ao vivo:** novo botão **📡 LSA**, ao lado do **📡 LNB**. Ele lista os jogos da competição de ontem até os próximos 3 dias (os ao vivo primeiro), com placar, horário de Brasília e fase. Também aceita o link da página do jogo no site da FIBA.
- Depois de vincular, funciona como a LNB: placar, times e período se atualizam sozinhos a cada 30 segundos, e os atalhos **Parciais**, **Cestinhas**, **Destaques**, **Do quarto** e **Última cesta** usam as estatísticas oficiais da FIBA. A página pública da cobertura também mostra o placar ao vivo.
- A linha de status indica a fonte do jogo ("LNB" ou "LSA"). A estrutura já está pronta para outros campeonatos da FIBA Américas.

## 1.24 — 10/11/2026

- **Escolher a foto de capa da cobertura:** abra a cobertura pelo app (link **Página e capa ↗** na barra do fio, ou app.nasquadras.online/c/… para coberturas antigas). Cada foto ganha o botão **☆ Usar como capa**; a escolhida fica marcada com **★ Capa**. A capa aparece no Início, na lista de Coberturas e na prévia dos links compartilhados. Sem escolha, continua valendo a primeira foto.

## 1.23 — 07/11/2026

- **Podcast no site** (menu **Podcast**): a página nasquadras.online/podcast mostra o A Temporada com a capa, a apresentação e os links do Spotify e do RSS, e todos os episódios, do mais novo ao mais antigo, cada um com **player de áudio** próprio, data, duração, temporada e número.
- **Página de cada episódio** (nasquadras.online/podcast/…): descrição completa, player e outros episódios. Entra no mapa do site e no IndexNow, para os buscadores acharem.
- **Atualização automática:** a cada hora o app confere o feed do Spotify; episódio novo aparece sozinho no site e no Início.
- **Divulgação automática** dos episódios novos no Threads, Bluesky, Mastodon e X, com o link da página. Os episódios que já existiam (inclusive o "Not Made in USA") não são divulgados.
- **Aba Podcast no app:** lista dos episódios, **↻ Atualizar agora**, **Divulgar** (manual, para qualquer episódio) e **Esconder** do site.

## 1.22 — 04/11/2026

- **security.txt** em nasquadras.online/.well-known/security.txt (padrão RFC 9116): diz a quem achar uma falha para onde avisar (pedro.rodrigues@nasquadras.online). A validade se renova sozinha, sempre um ano à frente.
- **Login do app protegido na Cloudflare:** regra de limite de tentativas no /api/login (muitas tentativas seguidas do mesmo endereço são bloqueadas por alguns segundos).
- **Speed optimizations** ligado na Cloudflare: pré-carrega a próxima página provável e acelera a reconexão de quem volta ao site.

## 1.21 — 31/10/2026

- **Encerrar a cobertura zera o jogo:** placar, times e período voltam ao zero e o jogo da LNB é desvinculado, pronto para a próxima cobertura.
- **Post logo depois de encerrar:** se você publicar até **30 minutos** depois de encerrar, o app pergunta se o post vai **no mesmo fio**. Sim = a cobertura é reaberta, o post responde no fio (Threads, Bluesky, Mastodon) e entra na página do jogo no site. Não = sai solto, e a pergunta não se repete para essa cobertura.

## 1.20 — 31/10/2026

- **Mastodon (mastodon.social)** como destino, ao lado de Threads, Bluesky, Site e X: botão **Mastodon** no compositor e indicador da conta no topo.
- **Fio da cobertura também no Mastodon:** o 1º post sai público e as respostas saem **"não listadas"** (quem segue vê, sem encher as linhas do tempo públicas). Texto acima de 500 caracteres vira fio numerado.
- Até 4 fotos ou 1 vídeo, com as descrições (alt). Hashtags seguem a regra do Bluesky (post solto, 1º do fio e a partir do fim de jogo).
- **Menções:** nova coluna **Mastodon** em **@ Menções** (ex.: fulano@mastodon.social).
- Vale também para os **agendados** e as **sequências**.
- App no celular: os destinos quebram em duas linhas e o topo não sobrepõe mais o nome.

## 1.19 — 31/10/2026

- **Prévia do link no editor do Ao vivo:** ao colar um link no texto (inclusive encurtado, como bit.ly), aparece logo abaixo o card que as redes vão montar: imagem, título, descrição e o site de destino real ("jb.com.br (via bit.ly)").
- **Avisos antes de publicar:** com foto ou vídeo anexado, o card não aparece no Threads nem no Bluesky; página sem imagem de prévia; imagem grande demais para a miniatura do Bluesky; link que o site não deixa ler.
- **🖼️ Usar a imagem como foto do post:** baixa a imagem da prévia e anexa como foto normal (comprimida como as outras, com descrição "Imagem de: título"). Use com imagens que você pode publicar.

## 1.18 — 30/10/2026

- **Sequência de posts no agendamento:** no painel **⏰ Agendar**, o botão **＋ Agendar e escrever o próximo** agenda o post e deixa o painel aberto no mesmo horário, já como resposta no fio. Escreva o próximo, toque de novo, e no último use **Agendar**.
- Na hora marcada, os posts saem **em ordem, segundos um depois do outro**, cada um numa execução própria do app (sem estourar o limite de chamadas do plano gratuito). Se algo travar, a rotina de cada minuto continua de onde parou.
- Na lista **Agendados**, cada post mostra a posição: "sequência 2/3".
- No **X** (Buffer), cada post seguinte da sequência vai 1 minuto depois do anterior, para garantir a ordem.
- Ao abrir o agendamento, o horário sugerido passa a ser **o mesmo do último agendado** (entra na sequência), em vez de 1 minuto depois.

## 1.17 — 30/10/2026

- **IndexNow mais confiável:** o aviso aos buscadores tenta o Bing direto, depois o Yandex e o servidor geral do IndexNow. Se todos recusarem, usa a **chave da API do Bing Webmaster Tools** (cota própria da sua conta), quando configurada.
- **Vamos conversar** antes de **Sobre** no menu.

## 1.16 — 29/10/2026

- **Vamos conversar** no menu do site: a página **nasquadras.online/conversar** mostra os horários livres da sua agenda pública do Google. A pessoa escolhe o horário e o agendamento é feito ali mesmo (com link para abrir a agenda em outra janela).

## 1.15 — 29/10/2026

- **Apoie:** caixa com **Pix** (QR Code e botão **Copiar código Pix**, valor livre) e **Ko-fi** no Início, no fim dos textos do blog e no Sobre, além da página própria **nasquadras.online/apoie**, boa para divulgar na bio das redes. Link **Apoie** no rodapé.
- O Pix aparece assim que a chave for configurada; até lá, a caixa mostra só o Ko-fi.

## 1.14 — 29/10/2026

- **Newsletter no site:** caixa de inscrição do Substack (oficial e gratuita) no Início, ao lado do Zona de Conforto, no fim de cada texto do blog e na página Sobre. Quem se inscreve entra direto na lista do Substack.
- **Substack** nos links **Siga** e no rodapé.

## 1.13 — 29/10/2026

- **Buscadores avisados na hora (IndexNow):** a cada 10 minutos, o app avisa o Bing (e Yandex, Seznam, Naver e outros) das páginas novas ou alteradas: textos do blog, coberturas e posts novos nelas, coluna, Zona de Conforto e Sobre. Nada muda no jeito de publicar. Na primeira vez, o site inteiro foi enviado.
- **Crawler Hints** ligado na Cloudflare (Caching → Configuration).
- O Google não usa o IndexNow; para ele continua valendo o mapa do site no Search Console.

## 1.12 — 29/10/2026

- **Site no endereço principal:** o site saiu do Squarespace e agora responde em **nasquadras.online** (o **www** redireciona para lá). O app continua em **app.nasquadras.online**.
- Links oficiais (Google, RSS, mapa do site, compartilhamentos e divulgações) passam a usar nasquadras.online.
- O botão **Ver site** do app abre nasquadras.online; quem acessar nasquadras.online/app é levado ao app.
- E-mail do domínio (iCloud) não foi alterado.

## 1.11 — 29/10/2026

- **Audiência do site com o Cloudflare Web Analytics** (gratuito e sem cookies, então sem faixa de consentimento): visitas, páginas mais lidas, de onde vêm os leitores, país, dispositivo e velocidade de carregamento. Medido só nas páginas públicas: o uso do app não entra na conta. Painel em Cloudflare → Analytics → Web analytics.

## 1.10 — 29/10/2026

- **Início com destaques:** logo abaixo da apresentação (e do aviso de jogo ao vivo), **Coberturas** e **Coluna Nas Quadras** aparecem lado a lado no computador e em sequência no celular. Em cada uma, o mais recente vem grande, com foto (placar final e número de posts na cobertura; resumo e link para o JB na coluna), e os anteriores numa lista logo abaixo.
- O blog vem em seguida (6 textos mais recentes), com Zona de Conforto e Siga na lateral.
- Cobertura aberta com o título padrão ("Cobertura") passa a aparecer com o nome dos times ("Botafogo x Caxias do Sul").

## 1.9 — 29/10/2026

- **Importar posts do WordPress** (Blog → **📦 Importar posts do WordPress**): traz os posts publicados de um site WordPress.com já publicados no blog, com a **data original**, as **fotos copiadas** para cá, os **vídeos** (YouTube, Spotify, VideoPress) como player e os **posts do X e do Instagram** incorporados. A primeira foto (ou a miniatura do vídeo) vira a capa; a categoria é escolhida pelo assunto (NBB, NBA, Seleção…), e dá para mudar no editor. Rodar de novo não duplica. Há um modo de simulação.
- **Posts do X e do Instagram no editor do Blog:** o botão de vídeo agora aceita também links de posts do X e do Instagram; eles aparecem no editor como um bloco e, no site, como o post incorporado.
- **Correção:** o editor salvava vídeos do YouTube/Spotify/Vimeo como link em vez de player. Agora o player é mantido ao salvar.

## 1.8 — 29/10/2026

Playlists do Zona de Conforto criadas pelo próprio app, direto no Spotify.

- **Conectar Spotify** (aba **Zona**): login seguro na sua conta, sem senha nem chave secreta guardada.
- **Nova edição a partir da lista:** informe número, data e tema, cole as músicas ("Música - Artista" ou "Artista - Música") e toque em **Buscar músicas no Spotify**. O nome da playlist se monta sozinho ("Zona de Conforto · Ep. 7 · 02/06/2026").
- **Conferência faixa a faixa:** cada música vem com a melhor opção e alternativas (álbum e duração), botão para ouvir e campo para buscar outra versão. Versões ao vivo, remix e medley perdem prioridade; as duvidosas ficam com borda amarela e as não encontradas, com borda vermelha.
- **Um botão faz o resto:** cria a playlist **pública** no seu Spotify, com descrição do programa e as faixas na ordem, e publica a edição no site. Divulgação opcional no Threads e no Bluesky.
- **Importar playlists antigas:** lista as suas playlists com "Zona de Conforto" no nome; as marcadas ficam públicas e entram no site com a data lida do nome.
- O TuneMyMusic e o conector do Claude deixam de ser necessários.

## 1.7 — 29/10/2026

- **Zona de Conforto com as edições do programa:** a página do site lista as edições, das mais recentes para as mais antigas, cada uma com o **player do Spotify** tocável, número, data, tema e resumo. No computador, em duas colunas.
- **Nova aba Zona no app:** cole o link da playlist no Spotify e o app lê o nome, a capa, o número e a data da edição (de nomes como "Ep. 6 · 26/05/2026" ou "11 de agosto 2026"). Você revisa, acrescenta tema e resumo e adiciona. Dá para editar e remover.
- Aviso quando a playlist parece **privada** (o player não toca para os visitantes).
- O Início mostra a playlist mais recente no cartão do Zona de Conforto.
- A apresentação do programa continua editável em **Páginas → Zona de Conforto**.

## 1.6 — 29/10/2026

Site adaptado ao computador (o app já estava desde a 1.4).

- **Início:** em telas largas, textos do blog e coberturas à esquerda; à direita, uma coluna fixa com a **Coluna Nas Quadras** (com a foto da mais recente), o **Zona de Conforto** e os links **Siga** (Threads, Bluesky, X, YouTube e a coluna no JB).
- **Página do jogo:** os posts à esquerda e o **placar fixo à direita**, sempre visível enquanto se rola a cobertura.
- **Coluna:** cards em duas colunas.
- **Blog e artigos:** cards maiores e texto com largura e tamanho de leitura confortáveis.
- Site inteiro mais largo (até 1200px), com letras um pouco maiores no computador.
- Rodapé com **X** e **YouTube**, além de Threads, Bluesky e RSS.
- No celular, nada muda: a coluna da direita vira o fim da página e o placar continua no topo do jogo.

## 1.5 — 29/10/2026

Ajustes a partir da primeira cobertura completa (Botafogo 84 x 82 Caxias do Sul, 28/10).

- **Hashtags no Threads:** o Threads aceita um tema por post. Agora a primeira hashtag fixa (ex.: #NBB) vai como **tema** e o texto sai limpo, sem o "#NasQuadras" solto no fim.
- **Hashtags no Bluesky:** saem no post solto, no **1º post do fio** e a partir do **fim de jogo**. As respostas do meio do fio ficam sem elas.
- **Site:** os posts da cobertura aparecem sem as hashtags.
- **Card de link no Bluesky:** um post sem foto ou vídeo ganha a prévia do primeiro link (título, descrição e miniatura), como o Threads já faz. Para links do YouTube, a prévia traz o título da transmissão.
- **Destaques sem repetição:** quando o mesmo jogador lidera mais de uma estatística, ele aparece uma vez só: "Vini Chagas 27 pts e 9 reb · Vithinho 8 ast".
- **Fim de quarto mais claro:** com o jogo vinculado à LNB, o placar mostra o relógio durante o quarto ("2º quarto · 05:32") e "Fim do 1º quarto", "Intervalo" ou "Fim do 3º quarto" quando o relógio zera. O atalho **Fim do quarto** já traz a parcial do quarto e os cestinhas.
- **Menções por rede** (botão **@ Menções**, ao lado das hashtags): cada apelido aponta para o perfil em cada rede. Escreva `@nbb` e o Threads recebe `@nbb`; numa rede sem o perfil, sai o nome ("NBB"). No Bluesky, menções a perfis existentes viram link.
- Linhas em branco repetidas no texto viram uma só.

## 1.4 — 28/10/2026

- **App no computador:** em telas largas, o Ao vivo tem duas colunas (compositor à esquerda; Agendados e Últimos posts fixos à direita). Blog, Coluna e Páginas ficam centralizados.
- **Atalho Ctrl+Enter** (⌘+Enter no Mac) para publicar.
- Correção: textos longos sem espaço (links) não alargam mais a página no celular.

## 1.3 — 28/10/2026

- **X pelo Buffer no botão Publicar:** novo destino **X**. O post sai na hora pela API do Buffer, com até 4 fotos ou 1 vídeo.
- **Versão para o X:** quando o texto passa de 280 caracteres, aparece uma caixa para encurtar só a versão do X.
- **Copiar** agora fica ao lado de **Agendar**, abaixo do Publicar.
- Verificação da chave do Buffer ao abrir o app.

## 1.2 — 28/10/2026

- **Agendamento** (botão **⏰ Agendar**): data, hora e o papel do post no fio: **abrir a cobertura** (1º post do fio, cria a página do jogo no site), **responder no fio** ou **post solto**.
- Uma rotina a cada minuto publica os agendados em ordem. A lista **Agendados** permite editar, cancelar e publicar agora.
- Com o X marcado, o post agendado também entra na fila do Buffer no mesmo horário. Cancelar ou editar no app atualiza o Buffer.

## 1.1 — 28/10/2026

- **Google Docs → blog:** o menu **Nas Quadras → Enviar para o blog…** no documento-modelo envia o texto (título, intertítulos, negrito, itálico, links, listas, citações e fotos) como rascunho ou publicado. Reenviar atualiza o mesmo artigo.
- Painel lateral no Docs com categoria, resumo, capa e divulgação no Threads e no Bluesky.
- Conexão por código gerado no app (**Blog → Publicar do Google Docs**), que pode ser trocado ou revogado a qualquer momento.

## 1.0 — 27/10/2026

Primeira versão completa.

- **Ao vivo:** um texto, com fotos e vídeos, publicado ao mesmo tempo no **Threads** e no **Bluesky**. Contadores por rede e fio numerado automático no Bluesky acima de 300 caracteres.
- **Placar** digitável ou com botões +1/+2/+3, período e atalhos de texto.
- **Fio da cobertura:** cada post responde ao anterior, nas duas redes.
- **LNB:** placar automático e atalhos com dados reais (Parciais, Cestinhas, Destaques, Do quarto, Última cesta).
- **Botão Copiar** para colar no X.
- **Site:** página por cobertura (posts, placar ao vivo, galeria de fotos), Início, Blog com editor visual, Coluna (cards a partir do link do JB), Zona de Conforto e Sobre, com RSS e mapa do site.
- Endereço próprio: **app.nasquadras.online**.
