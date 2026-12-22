-- Banco do site público das coberturas (Cloudflare D1).
-- Uma linha em `games` por cobertura (página) e uma em `posts` por post.

CREATE TABLE IF NOT EXISTS games (
  slug        TEXT PRIMARY KEY,          -- ex.: minas-storm-x-pato-basquete-27-10-2026
  title       TEXT NOT NULL,             -- ex.: Minas Storm x Pato Basquete
  lnb_id      TEXT,                      -- ID da partida na LNB, quando vinculado
  home        TEXT,                      -- mandante (como aparece no placar)
  away        TEXT,                      -- visitante
  home_score  INTEGER,
  away_score  INTEGER,
  period      TEXT,                      -- 1Q, 2Q, INT, 3Q, 4Q, OT, FINAL
  status      TEXT NOT NULL DEFAULT 'live', -- live | ended
  started_at  INTEGER NOT NULL,          -- epoch ms
  updated_at  INTEGER NOT NULL,
  cover_key   TEXT,                      -- primeira foto, usada na prévia de compartilhamento
  cover_pos   TEXT                       -- enquadramento da capa: "x y" em % (ex.: "50 20"); vazio = centro
);

CREATE TABLE IF NOT EXISTS posts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  game_slug   TEXT NOT NULL REFERENCES games(slug) ON DELETE CASCADE,
  text        TEXT NOT NULL DEFAULT '',
  media       TEXT NOT NULL DEFAULT '[]', -- JSON: [{ key, kind, width, height, alt }]
  score       TEXT,                       -- placar no momento do post, ex.: "86 x 65 · Final"
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS posts_by_game ON posts (game_slug, id);
CREATE INDEX IF NOT EXISTS games_by_start ON games (started_at DESC);

-- Blog: artigos escritos no editor visual do app.
CREATE TABLE IF NOT EXISTS articles (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,     -- endereço: /blog/<slug>
  title        TEXT NOT NULL,
  summary      TEXT NOT NULL DEFAULT '',
  body_html    TEXT NOT NULL DEFAULT '', -- HTML já limpo pelo servidor
  cover_key    TEXT,                     -- foto de capa no R2
  category     TEXT NOT NULL DEFAULT 'Opinião',
  status       TEXT NOT NULL DEFAULT 'draft', -- draft | published
  published_at INTEGER,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS articles_pub ON articles (status, published_at DESC);

-- Artigos com hora marcada (Blog → Agendar): seguem como rascunho até run_at.
CREATE TABLE IF NOT EXISTS article_schedule (
  article_id INTEGER PRIMARY KEY,
  run_at     INTEGER NOT NULL,
  announce   INTEGER NOT NULL DEFAULT 0, -- 1 = divulgar no Threads e no Bluesky ao publicar
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS article_schedule_due ON article_schedule (run_at);

-- Páginas fixas editáveis no app: sobre, coluna, zona-de-conforto.
CREATE TABLE IF NOT EXISTS pages (
  slug       TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body_html  TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

-- Coluna Nas Quadras: links das colunas publicadas no Jornal do Brasil
-- (título, foto e data lidos da página; a foto é copiada para o R2).
CREATE TABLE IF NOT EXISTS columns (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  url          TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  summary      TEXT NOT NULL DEFAULT '',
  image_key    TEXT,                     -- cópia da foto no R2
  image_url    TEXT,                     -- foto original (reserva)
  source       TEXT NOT NULL DEFAULT 'Jornal do Brasil',
  published_at INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS columns_by_date ON columns (published_at DESC);

-- Posts agendados no app (Ao vivo → Agendar). A rotina de cada minuto publica
-- os que venceram; a versão do X vai para a fila do Buffer (buffer_id).
CREATE TABLE IF NOT EXISTS scheduled (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  run_at     INTEGER NOT NULL,
  text       TEXT NOT NULL DEFAULT '',
  media      TEXT NOT NULL DEFAULT '[]',   -- JSON: [{ key, kind, mime, width, height, alt }]
  targets    TEXT NOT NULL DEFAULT '{}',   -- JSON: { threads, bluesky, site }
  thread     TEXT NOT NULL DEFAULT 'none', -- start (abre a cobertura) | reply | none
  title      TEXT,                         -- título da cobertura, quando abre o fio
  lnb_id     TEXT,
  origin     TEXT NOT NULL,                -- endereço público do app (URLs das mídias)
  x_text     TEXT,                         -- texto para o X (via Buffer)
  buffer_id  TEXT,
  status     TEXT NOT NULL DEFAULT 'pending', -- pending | sending | sent | partial | error | canceled
  result     TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scheduled_due ON scheduled (status, run_at);

-- Zona de Conforto: edições do programa com a playlist do Spotify de cada uma.
CREATE TABLE IF NOT EXISTS episodes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  playlist_id   TEXT NOT NULL UNIQUE,       -- ID da playlist no Spotify
  number        INTEGER,                    -- número da edição (opcional)
  aired_at      INTEGER,                    -- data em que foi ao ar
  title         TEXT NOT NULL DEFAULT '',   -- tema da edição (opcional)
  summary       TEXT NOT NULL DEFAULT '',
  playlist_name TEXT NOT NULL DEFAULT '',   -- nome da playlist no Spotify
  image_url     TEXT,                       -- capa da playlist (Spotify)
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS episodes_by_date ON episodes (aired_at DESC);

-- Podcast (feed RSS do Spotify for Creators): um registro por episódio.
CREATE TABLE IF NOT EXISTS podcast_episodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guid TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description_html TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  audio_url TEXT NOT NULL,
  audio_type TEXT NOT NULL DEFAULT 'audio/mpeg',
  duration_s INTEGER,
  image_url TEXT,
  season INTEGER,
  episode INTEGER,
  link TEXT,
  published_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  announced INTEGER NOT NULL DEFAULT 0,
  announce_result TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS podcast_published ON podcast_episodes (published_at DESC);

-- Resultados do NBB guardados ao longo do dia (a LNB só mostra os jogos do dia),
-- para o resumo da manhã seguinte (Alexa, Siri, /resultados).
CREATE TABLE IF NOT EXISTS nbb_results (
  id TEXT PRIMARY KEY,            -- id da partida na LNB
  game_date TEXT NOT NULL,        -- AAAA-MM-DD (Brasília), dia em que o jogo começou
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,           -- live | final
  period INTEGER NOT NULL DEFAULT 1,
  competition TEXT NOT NULL DEFAULT '',
  top_name TEXT,                  -- cestinha do jogo
  top_team TEXT,
  top_pts INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS nbb_results_by_date ON nbb_results (game_date);

-- Skill da Alexa: registro curto dos pedidos recebidos (os 200 mais recentes), para diagnóstico.
CREATE TABLE IF NOT EXISTS alexa_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, colo TEXT, ok INTEGER NOT NULL, info TEXT);

-- Marcadores de assunto (Flamengo, Botafogo, NBB) dos itens do site.
-- kind: blog (articles.id), game (games.slug), column (columns.id), podcast (podcast_episodes.id).
-- O marcador de ano não é guardado: sai da data do item.
CREATE TABLE IF NOT EXISTS item_tags (
  kind    TEXT NOT NULL,
  item_id TEXT NOT NULL,
  tag     TEXT NOT NULL,
  PRIMARY KEY (kind, item_id, tag)
);
CREATE INDEX IF NOT EXISTS item_tags_by_tag ON item_tags (tag, kind);
-- Itens que já passaram pela marcação automática (ou foram marcados no app).
CREATE TABLE IF NOT EXISTS tagged_items (
  kind    TEXT NOT NULL,
  item_id TEXT NOT NULL,
  at      INTEGER NOT NULL,
  PRIMARY KEY (kind, item_id)
);

-- Acessos por item do site (contados no próprio site, sem robôs e sem as visitas do Pedro).
-- kind: blog (articles.id), game (games.slug), column (columns.id: cliques no site para ler no JB).
-- imported: estimativa da Cloudflare Web Analytics antes do contador existir.
CREATE TABLE IF NOT EXISTS page_views (
  kind       TEXT NOT NULL,
  item_id    TEXT NOT NULL,
  views      INTEGER NOT NULL DEFAULT 0,
  imported   INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (kind, item_id)
);
