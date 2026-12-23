# Nas Quadras Online

Webapp para coberturas ao vivo: escreve uma vez e publica ao mesmo tempo no **Threads** e no **Bluesky**, com fotos e vídeos. Roda na Cloudflare (Workers + R2 + KV), no plano gratuito.

## O que ele faz

- **Placar do jogo** digitável ou com botões +1/+2/+3, período e atalhos ("Cesta de 3", "Fim do quarto", "Final") que inserem o placar no texto.
- **Placar automático pela LNB**: o botão *📡 LNB* lista os jogos do dia (ou aceita o link da página do jogo) e, depois de vincular, o placar, os times e o período se atualizam sozinhos a cada 30 segundos. Atalhos com dados reais: *Parciais*, *Cestinhas*, *Líderes* (pontos, rebotes, assistências, roubos, tocos e erros de cada time), *Destaques* (pontos, rebotes e assistências), *Do quarto* e *Última cesta*. Os dados vêm dos mesmos arquivos que a página "Tempo real" do site da LNB usa.
- **Placar automático pela FIBA (Liga Sul-Americana)**: o botão *📡 LSA* lista os jogos da competição (de ontem até 3 dias à frente) ou aceita o link do jogo em fiba.basketball. O vínculo usa o id `fiba:<número>` e passa pelos mesmos atalhos e pela mesma rota `/api/lnb/game`. Rotas: `GET /api/fiba/events`, `GET /api/fiba/games?event=lsa`, `POST /api/fiba/resolve`. Novos campeonatos entram na lista `EVENTS` de `src/fiba.js`.
- **Fio da cobertura**: toque em *Iniciar fio do jogo* e o próximo post abre o fio; os seguintes saem como respostas ao anterior, no Threads e no Bluesky. A chave *Responder no fio* permite soltar um post avulso sem encerrar o fio. *Encerrar* volta aos posts soltos e zera placar, times e o vínculo com a LNB; um post publicado até 30 min depois pergunta se continua no mesmo fio (`POST /api/coverage/resume`).
- **Site público das coberturas** (`/c`): cada cobertura vira uma página com placar (ao vivo pela LNB, quando vinculado), posts com horário e fotos, além de uma galeria. A página se atualiza sozinha durante o jogo e mostra prévia com placar e foto ao ser compartilhada. No app, a chave *Site* envia o post para a página da cobertura ativa. Logado no app, você vê o botão *Apagar* em cada post do site.
- **Site principal** (`nasquadras.online`): Início (cobertura ao vivo em destaque, últimos textos e coberturas), Coberturas, **Blog**, Coluna Nas Quadras, Zona de Conforto e Sobre, com RSS (`/rss.xml`) e mapa do site (`/sitemap.xml`). No domínio principal o site fica na raiz (www redireciona; `/app` leva a app.nasquadras.online). Em app.nasquadras.online, o app fica em `/` e o início do site em `/inicio`. `SITE_URL` define o endereço oficial dos links.
- **Editor visual no app** (abas *Blog* e *Páginas*): título, categoria, capa, resumo e texto com intertítulos, negrito, links, citações, listas, fotos e vídeos do YouTube/Spotify/Vimeo. Rascunho, pré-visualização, publicar, agendar (a rotina de cada minuto publica no horário), voltar para rascunho e excluir; divulgação opcional no Threads e no Bluesky ao publicar. O HTML é limpo no servidor antes de ir para o site.
- **Google Docs → blog**: um script no documento-modelo do Google Docs (`public/gdocs/NasQuadras.js`) cria o menu *Nas Quadras → Enviar para o blog…*, com painel para categoria, resumo, capa e divulgação. O texto (título, subtítulo, intertítulos, negrito/itálico, links, listas, citações e fotos) vai como rascunho ou publicado; reenviar o mesmo documento atualiza o mesmo artigo. A conexão usa um código gerado no app (aba *Blog → Publicar do Google Docs*); só o resumo SHA-256 dele fica guardado.
- **Coluna Nas Quadras** (`/coluna`): na aba *Coluna* do app, cole o link completo de uma coluna publicada (JB ou outro site); o app lê título, foto, data e o início do texto, você revisa e adiciona. A página mostra os cards com link para o texto original; a foto é copiada para o R2. Divulgação opcional no Threads e no Bluesky.
- **Agendamento** (botão *⏰ Agendar* no Ao vivo): escolha data e hora e se o post **abre a cobertura do jogo** (vira o 1º do fio no Threads e no Bluesky e cria a página no site), **responde no fio** ou sai solto. Uma rotina roda a cada minuto e publica os que venceram, em ordem. A lista *Agendados* permite editar, cancelar ou publicar agora. Marcando *X*, a versão para o X (até 280 caracteres) vai para a fila do **Buffer** no mesmo horário; cancelar ou editar no app também atualiza o Buffer.
- **Prévia de link no editor** (`src/linkpreview.js`, `POST /api/link/preview`, `GET /api/link/image`): segue encurtadores até a página final, lê Open Graph (o mesmo leitor do card do Bluesky), avisa sobre mídia anexada, falta de imagem ou miniatura grande demais; o botão *Usar a imagem como foto do post* baixa a imagem pelo servidor (CORS) e a passa pelo mesmo fluxo de compressão e envio das fotos.
- **Podcast** (`src/podcast.js`, tabela `podcast_episodes`, `/podcast` e `/podcast/<slug>`): lê o feed RSS do Spotify for Creators (`PODCAST_FEED`) a cada hora (minuto 37 da rotina), grava/atualiza os episódios e divulga um episódio novo por rodada no Threads, Bluesky, Mastodon e X. Na primeira leitura, tudo entra como já divulgado (`podcast:baseline` no KV); episódio com mais de 7 dias não é divulgado sozinho. App: aba Podcast (`/api/podcast`, `/sync`, `PUT /:id` esconder, `POST /:id/announce`).
- **Mastodon** (`src/mastodon.js`, `POST /api/mastodon/post`): token de acesso da conta no segredo `MASTODON_TOKEN` (escopos `write:statuses write:media`; `read:accounts` para mostrar a conta), servidor em `MASTODON_INSTANCE`. Fio da cobertura com `in_reply_to_id` (1º público, respostas não listadas), até 4 fotos ou 1 vídeo (`/api/v2/media`, espera o processamento), acima de 500 caracteres vira fio numerado.
- **Sequência agendada**: posts no mesmo horário saem em ordem (id), um por execução; depois de cada um, a rotina chama o próprio Worker pela ligação `SELF` (rota interna autenticada com `SESSION_SECRET`) para publicar o seguinte segundos depois, com limite de chamadas novo. Enquanto um post está saindo, a rotina de cada minuto espera. No X, cada post seguinte da sequência vai 1 min depois no Buffer.
- **X pelo Buffer**: o destino *X* no compositor publica no X na hora, pela API do Buffer (modo "publicar agora"). Se o texto passar de 280 caracteres, aparece a *Versão para o X* para encurtar. Vale também para os agendados. O X recebe até 4 fotos ou 1 vídeo; pelo Buffer cada post sai solto.
- **TikTok pelo Buffer**: o destino *TikTok* envia o vídeo do post (na hora ou agendado) para o canal em `BUFFER_TIKTOK_CHANNEL` (`wrangler.jsonc`), com o texto e até 5 hashtags. Sem o canal, o botão fica desligado. A opção se desmarca depois de cada post. Cancelar ou editar no app também atualiza o Buffer. A página `/tiktok` do site recebe quem vem dos vídeos (fora do sitemap e dos buscadores).
- **Fio no X (direto pela API)**: com as chaves `X_*` cadastradas, os posts com *X* marcado durante uma cobertura ativa vão direto pela API do X, cada um respondendo ao anterior. Se a abertura saiu antes pelo Buffer, toque em *🔗 Continuar fio no X* na barra da cobertura e cole o link do último post: o próximo post responde a ele. No fio direto vão texto e até 4 fotos (vídeo ainda não). Fora da cobertura, o X continua pelo Buffer. Passo a passo, custos e configuração das chaves: [public/ajuda-fio-x.md](public/ajuda-fio-x.md), o mesmo texto que abre no botão **?** da barra da cobertura.
- **Zona de Conforto** (`/zona-de-conforto`): edições do programa com o player da playlist do Spotify. Na aba *Zona* do app, cola-se o link da playlist; número e data da edição são lidos do nome (oEmbed do Spotify).
- **Spotify** (aba *Zona*): login PKCE (só `SPOTIFY_CLIENT_ID`, sem segredo); a partir da lista de músicas, busca cada faixa (com ranking e alternativas), cria a playlist pública (`POST /me/playlists` + `/items`) e publica a edição; importa as playlists antigas. Requer app no developer.spotify.com com o redirect `https://app.nasquadras.online/auth/spotify/callback`, dono Premium e o e-mail em *User Management*.
- **Importação do WordPress** (Blog → *Importar posts do WordPress*): API pública do WordPress.com, em lotes de 3 posts (limite de chamadas do Worker); data original, fotos copiadas para o R2, players e posts do X/Instagram (scripts deles só nas páginas que precisam).
- **Hashtags fixas** (liga/desliga), aplicadas conforme a rede: no Threads, a 1ª vira o *tema* do post (`topic_tag`) e o texto sai limpo; no Bluesky, saem no post solto, no 1º post do fio e a partir do fim de jogo; no X, sempre; no site, nunca.
- **Menções por rede** (*@ Menções*): apelidos que viram o perfil certo em cada rede (ou o nome, sem perfil). No Bluesky, menções a perfis existentes viram link.
- **Card de link no Bluesky**: post sem foto/vídeo ganha a prévia do 1º link (oEmbed para o YouTube).
- **Newsletter (Substack)**: caixa com o formulário oficial de inscrição (`SUBSTACK/embed`) no Início, no fim dos textos do blog e no Sobre; Substack nos links *Siga* e no rodapé. O Substack não tem API pública de publicação, então a newsletter é escrita lá.
- **Apoie** (`/apoie` e caixa no Início, artigos e Sobre): Ko-fi (`KOFI_URL`) e Pix estático com QR Code e copia e cola gerados no servidor (`src/pix.js`, BR Code do Banco Central com CRC16; `PIX_KEY`, `PIX_NAME`, `PIX_CITY`). Sem `PIX_KEY`, só o Ko-fi aparece.
- **IndexNow** (Bing, Yandex, Seznam, Naver…): a cada 10 minutos, a rotina compara o banco com a última verificação e envia os endereços novos ou alterados (artigos, coberturas e posts novos, coluna, Zona, páginas fixas) para `api.indexnow.org`. A chave pública (`INDEXNOW_KEY`) fica em `/<chave>.txt`. Tenta `www.bing.com/indexnow`, `yandex.com/indexnow` e `api.indexnow.org`; se todos recusarem (429 é comum pelos IPs compartilhados dos Workers), usa a API de envio do Bing Webmaster Tools com o segredo `BING_API_KEY`. Depois de uma recusa, pausa 3 horas. O Crawler Hints da Cloudflare também está ligado.
- **Novidades**: registro de versões em `public/CHANGELOG.md`, aberto pelo link *Novidades* no rodapé do app.
- **Contadores** para os limites de cada rede (Threads 500, Bluesky 300). Acima de 300, o Bluesky recebe um **fio numerado** automaticamente.
- **Fotos e vídeos**: as fotos são comprimidas no próprio celular para caber no limite do Bluesky; os envios começam assim que você escolhe o arquivo. Campo de descrição (texto alternativo) em cada mídia.
  - Threads: até 10 mídias (carrossel, pode misturar foto e vídeo); vídeo até 5 min.
  - Bluesky: até 4 fotos **ou** 1 vídeo por post.
  - Limite de 100 MB por arquivo.
- **Links e hashtags clicáveis** no Bluesky.
- **Histórico** dos últimos posts com links.
- **Rotina a cada minuto** que publica os posts agendados, e **rotina diária** que renova o acesso ao Threads (o token dura 60 dias) e apaga do R2 a mídia com mais de 24 horas.

## Configuração (uma vez só)

### 1. Ligar o repositório à Cloudflare

No painel da Cloudflare: **Workers & Pages → Create → Import a repository** → escolha `prr2008/nasquadras-online`.

- Build command: deixe em branco
- Deploy command: `npx wrangler deploy`

Depois do primeiro deploy, o app fica em `https://nasquadras-online.<seu-subdominio>.workers.dev`. Cada atualização enviada ao GitHub é publicada sozinha.

O bucket R2 (`nasquadras-media`) e o KV (`nasquadras-online-kv`) já foram criados e estão referenciados no `wrangler.jsonc`.

### 2. Cadastrar os segredos

No Worker: **Settings → Variables and Secrets → Add**, sempre com o tipo **Secret**:

| Nome | O que colocar |
|---|---|
| `APP_PASSWORD` | Uma senha que você vai usar para entrar no app |
| `SESSION_SECRET` | Uma frase longa e aleatória qualquer (só o servidor usa) |
| `THREADS_APP_SECRET` | A "Chave secreta do app" do Threads, no painel da Meta |
| `BLUESKY_APP_PASSWORD` | A senha de app criada no Bluesky (nunca a senha principal) |
| `BUFFER_API_KEY` | (opcional) Chave da API do Buffer, em publish.buffer.com → Settings → API, com todas as permissões (vídeo exige `assets:write`). Para o X e o TikTok |
| `X_API_KEY`, `X_API_SECRET` | (opcional) "API Key and Secret" do app no developer.x.com → Projects & Apps → Keys and tokens. Para o fio da cobertura no X |
| `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` | (opcional) "Access Token and Secret" da conta @prr2008, gerados **depois** de pôr o app em *Read and write* (User authentication settings) |

O ID do app do Threads e o usuário do Bluesky (`BLUESKY_HANDLE`) não são segredos e ficam no `wrangler.jsonc`. Variáveis comuns criadas só no painel podem sumir num deploy; por isso, tudo que não é segredo fica no repositório.

### 3. Configurar o app na Meta

Em developers.facebook.com → seu app → **Casos de uso → Acessar a API do Threads → Personalizar**:

1. **Permissões**: `threads_basic`, `threads_content_publish` e `threads_manage_replies` (esta última é a que permite montar o fio).
2. **Configurações**: em *URLs de retorno de chamada de redirecionamento*, coloque
   `https://nasquadras-online.<seu-subdominio>.workers.dev/auth/threads/callback`
   (o próprio app mostra essa URL exata ao tocar em "Threads" no topo). Nos campos de *desinstalação* e *exclusão*, pode usar a mesma URL base.
3. **Funções do app → Funções → Testadores do Threads**: adicione sua conta do Threads e aceite o convite no app do Threads (Configurações → Conta → Permissões do site → Convites).

### 4. Conectar

Abra o app, entre com a `APP_PASSWORD`, toque em **Threads** no topo → **Conectar Threads** e autorize. O Bluesky conecta sozinho com os segredos do passo 2 (os indicadores no topo ficam verdes).

Dica: no iPhone, use **Compartilhar → Adicionar à Tela de Início** para abrir como app.

## Desenvolvimento

```bash
npm install
cp .dev.vars.example .dev.vars   # preencha os valores
npm run dev                      # http://localhost:8787
npm test
```

## Estrutura

```
public/          app (index.html, app.js, editor.js) e estilos do site (site.css)
public/gdocs/    script do Google Docs (Apps Script) que o app oferece para copiar
public/vendor/   Quill 2.0.3 (editor visual, licença BSD)
src/index.js     rotas, upload de mídia, login e rotina diária
src/threads.js   OAuth e publicação no Threads
src/bluesky.js   sessão e publicação no Bluesky
src/mastodon.js  publicação no Mastodon (token de acesso)
src/site.js      site: layout, menu e páginas das coberturas
src/pages.js     site: início, blog, artigo, páginas fixas, RSS e sitemap
src/schedule.js  posts agendados: cadastro e publicação pela rotina de cada minuto
src/buffer.js    Buffer (API GraphQL): fila do X
src/x.js         X direto (API v2, OAuth 1.0a): fio da cobertura
src/gdocs.js     Google Docs: código de conexão e importação do documento
src/zona.js      Zona de Conforto: edições e playlists do Spotify
src/spotify.js   Spotify Web API: login PKCE, busca de faixas, criação de playlists
src/coluna.js    coluna: leitura do link (Open Graph), cópia da foto e cadastro
src/wpimport.js  importação dos posts do WordPress.com
src/linkpreview.js prévia de link no editor (segue encurtadores) e imagem como foto
src/podcast.js   podcast: leitura do feed, páginas e divulgação
src/pix.js       Pix estático (copia e cola) e QR Code em SVG
src/indexnow.js  aviso aos buscadores (IndexNow) do que mudou no site
src/blogschedule.js artigos do blog com hora marcada
src/blog.js      blog e páginas fixas: banco D1 e limpeza do HTML do editor
src/lnb.js       leitura dos dados de tempo real da LNB
src/fiba.js      jogos e estatísticas ao vivo da FIBA (Liga Sul-Americana)
src/site.js      páginas das coberturas e edição (aba Coberturas: dados do jogo, capa, posts, apagar)
src/tags.js      marcadores (Flamengo, Botafogo, NBB + ano) dos itens; páginas /marcador/<slug> e /marcadores
src/alexa.js     skill da Alexa (POST /alexa): verificação da assinatura da Amazon e respostas
alexa/           modelo de conversa da skill (colar no JSON Editor do console da Alexa)
src/briefing.js  resumo da noite anterior (NBB guardado no D1 + NBA pela ESPN): /resultados, /briefing.txt, /briefing.json
src/coverage.js  fio da cobertura (último post de cada rede)
src/compose.js   texto de cada rede: hashtags/tema e menções
src/text.js      contagem de caracteres, fio e links/hashtags do Bluesky
schema.sql       tabelas do banco do site (D1)
test/            testes (com as APIs simuladas)
```
