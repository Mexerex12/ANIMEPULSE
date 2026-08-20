# AnimePulse

App desktop (Windows-first) para acompanhar animes: pesquise, adicione à sua lista,
e o app monitora automaticamente novos episódios, temporadas, trailers, filmes e
notícias — com notificações nativas do Windows.

## Stack

- **Tauri 2** (Rust) — shell nativo, SQLite, notificações do sistema
- **React 18 + TypeScript (strict) + Vite**
- **TailwindCSS** — dark mode por padrão
- **SQLite** via `tauri-plugin-sql` — 100% local, sem conta/login
- **Zustand** — estado global leve
- **Jikan API v4** (MyAnimeList, não-oficial mas estável e pública, sem API key) — fonte principal

## Como rodar (desenvolvimento)

Pré-requisitos: Node.js 18+, Rust (via [rustup](https://rustup.rs)), e os
[pré-requisitos de sistema do Tauri para Windows](https://v2.tauri.app/start/prerequisites/)
(Microsoft C++ Build Tools + WebView2, que já vem instalado no Windows 11 e na
maioria das instalações do Windows 10 atualizadas).

```bash
npm install
npm run tauri:dev
```

Isso abre a janela do app com hot-reload. O banco SQLite é criado automaticamente
(`animepulse.db`, na pasta de dados do app) com as migrations em
`src-tauri/migrations/`.

### Rodar só o frontend (sem janela nativa)

Útil para iterar rápido na UI, mas SQLite/notificações não funcionarão (essas
APIs só existem dentro do runtime Tauri):

```bash
npm run dev
```

### Testes

```bash
npm test
```

35 testes cobrindo: categorização de notícias, deduplicação/geração de ID,
detecção de novo episódio/mudança de status, cliente HTTP (retry/backoff),
e o provider Jikan (mapeamento de dados reais da API, com mocks de fetch).

## Build de produção / instalador Windows

```bash
npm run tauri:build
```

Gera um instalador `.msi` e `.exe` (NSIS) em `src-tauri/target/release/bundle/`,
conforme configurado em `src-tauri/tauri.conf.json` (`bundle.targets`).

**Isso precisa ser rodado em uma máquina com Rust instalado** (idealmente Windows,
para gerar um instalador nativo Windows sem cross-compilation). Não foi possível
compilar ou testar o lado Rust no ambiente onde este projeto foi gerado — veja
"Limitações" abaixo.

## Arquitetura

```
src/
  types/          tipos de domínio (Anime, NewsItem, Episode, Settings...)
  providers/       interfaces AnimeProvider / NewsProvider / ScheduleProvider
    jikan/         implementação real: Jikan (MyAnimeList)
    anilist/       ponto de extensão documentado para uma futura fonte AniList
  services/
    httpClient.ts   fetch com timeout, retry+backoff exponencial, rate limit por host
    cache.ts        cache TTL em memória (usado por todos os providers)
    dedup.ts        geração de ID estável + deduplicação de notícias
    newsCategorizer.ts  categorização por regras/keywords (com seam para IA futura)
    changeDetector.ts   detecção de novo episódio / mudança de status
    monitor.ts       orquestrador: roda uma passada de verificação sobre todos
                      os animes acompanhados, com concorrência limitada e
                      fallback entre providers — nunca derruba o app inteiro
    notifications.ts  ponte para tauri-plugin-notification, respeitando as
                       categorias habilitadas nas configurações
  db/client.ts      camada de acesso ao SQLite (via tauri-plugin-sql)
  state/store.ts    estado global (Zustand)
  pages/            Dashboard, Pesquisar, Meus Animes, Notícias, Próximos
                     Episódios, Detalhe do Anime, Configurações
  components/       Sidebar, AnimeCard, NewsCard, estados vazios/skeleton

src-tauri/
  src/lib.rs        setup do app, plugins (sql, notification, shell, store)
  src/ticker.rs      timer nativo em background que dispara verificações
                      periódicas mesmo com a janela minimizada
  src/commands.rs    comandos expostos ao frontend (ajustar intervalo, versão)
  migrations/        schema SQLite (anime, tracked_anime, episode, news,
                      update_event, settings, provider_cache)
```

Adicionar uma nova fonte de dados (RSS, AniList, etc.) significa implementar
`AnimeProvider`/`NewsProvider` e registrá-la no array de providers em
`src/App.tsx` — nenhuma outra parte do app precisa mudar.

## Fontes de dados utilizadas

- **Jikan v4** (`api.jikan.moe`) — busca, detalhes, episódios e notícias de anime.
  Pública, sem API key, limite documentado de 3 req/s / 60 req/min (respeitado
  pelo rate limiter em `httpClient.ts`).
- **AniList GraphQL** (`graphql.anilist.co`) — fonte de **fallback** para
  busca/detalhes de anime, usada automaticamente quando a Jikan falha. A
  Jikan tem um problema conhecido e recorrente de instabilidade na conexão
  com o MyAnimeList (ver issues abertas em `jikan-me/jikan-rest`), então essa
  segunda fonte, com infraestrutura independente, evita que o app fique
  inutilizável quando isso acontece. A AniList não oferece notícias nem lista
  detalhada de episódios (títulos/datas) via API pública — nesses casos o app
  mostra apenas os números de episódio conhecidos, nunca inventa título ou data.

## O que NUNCA é inventado

Seguindo o requisito do produto: se uma data de episódio, temporada ou notícia
não vier confiável da fonte, a UI mostra literalmente "Informação não
disponível." — nunca um valor inventado. Isso é reforçado no mapeamento do
provider Jikan (`nextEpisode.airingAt` só é preenchido se a fonte fornecer um
horário confiável) e nas páginas de detalhe/próximos episódios.

## Limitações conhecidas

1. **Rust/Tauri não foi compilado neste ambiente.** O sandbox onde este
   projeto foi gerado não tem Rust/Cargo instalado, e o firewall de rede não
   permite baixar o toolchain. O código Rust foi escrito seguindo a API real
   do Tauri 2, mas **precisa ser compilado e testado na sua máquina** antes do
   primeiro `npm run tauri:dev`.
2. **AniList cobre apenas busca/detalhes/contagem de episódios, não notícias.**
   Quando um anime é adicionado via fallback AniList, a central de notícias
   fica vazia para ele (a Jikan não tem esse anime no MAL para consultar
   notícias, ou pode falhar na mesma consulta). Mais fontes de notícia (RSS de
   Anime News Network, Crunchyroll) resolveriam isso.
3. **Sem teste end-to-end da UI real.** Os 35 testes automatizados cobrem a
   lógica de negócio (categorização, dedup, detecção de mudanças, HTTP,
   mapeamento de dados). Não há testes de interface (Playwright/WebDriver)
   nem verificação visual — o ambiente de geração não tem display gráfico.
4. **Notificações nativas do Windows não foram testadas de verdade** (o
   ambiente de geração não é Windows). A integração usa a API documentada do
   `tauri-plugin-notification`, mas confirme o comportamento na sua máquina.
5. **Broadcast time do Jikan** só fornece um texto livre (“Sundays at 09:30
   JST”), não um datetime ISO confiável — por isso `nextEpisode.airingAt` fica
   `null` mesmo para animes em lançamento. Resolver isso corretamente exigiria
   parsear esse texto e converter fuso horário, o que foi deixado de fora para
   não arriscar mostrar uma data errada.
6. **Sem build de instalador gerado.** Por não haver Rust no ambiente, não foi
   possível rodar `npm run tauri:build` e gerar o `.msi`/`.exe` final — isso
   precisa ser feito na sua máquina.

## Próximas melhorias recomendadas

- Adicionar uma fonte de notícias independente da Jikan (RSS de Anime News
  Network, Crunchyroll) para que animes adicionados via AniList também
  tenham notícias
- Parsear `broadcast.string` do Jikan em um horário local confiável, com aviso
  claro de que é uma estimativa (a AniList já fornece isso nativamente e
  confiável via `nextAiringEpisode.airingAt`)
- Testes end-to-end com WebDriver (`tauri-driver`) rodando em CI no Windows
- Tema light real (hoje só dark está implementado, apesar do seletor existir)
- Assinatura de código do instalador Windows (evita o aviso do SmartScreen)
