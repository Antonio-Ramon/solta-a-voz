# Solta a Voz v1: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Karaokê de festa no navegador: um Telão toca vídeos do YouTube e os celulares fazem Pedidos, reagem e moderam, tudo em tempo real.

**Architecture:** npm workspaces (`shared`, `backend`, `frontend`). As regras da Festa ficam em uma classe pura `Party` (sem IO, sem timers); um `PartyHub` cuida de conexões, timers e broadcast do estado completo; `ws` é só um adaptador fino. O Express serve a busca REST e o build do Angular no mesmo serviço.

**Tech Stack:** Node 24, TypeScript ESM estrito, Express 5, `ws`, zod, `youtubei.js` (busca), oEmbed do YouTube (verificação de incorporação), Angular 22 (standalone, signals, Less), three.js (só no Telão), `qrcode`, vitest, supertest.

**Spec:** `docs/briefing.md` (ler antes de qualquer tarefa), `GLOSSARY.md`, `docs/adr/0001-servico-unico-com-estado-em-memoria.md`.

## Global Constraints

- Interface em pt-BR. Nomes no código em inglês conforme a tabela da seção 11 do briefing (`Party`, `Stage`, `Host`, `Guest`, `Request`, `Performance`, `Reaction`, `Score`). Comentários em português.
- Sem banco de dados, sem conta, sem biblioteca de componentes, sem ESLint, sem CI. Prettier só no front (largura 100, aspas simples).
- `shared` contém só tipos e constantes literais; `exports` aponta direto para `src/index.ts`, sem build.
- REST só para a busca (`GET /api/search`). Todo o resto trafega por WebSocket em `/ws`.
- three.js só é importado pela rota `/tv/:code` (lazy). O celular não carrega three.js.
- Animações respeitam `prefers-reduced-motion`.
- Código da festa: 4 caracteres do alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (32 caracteres).
- Nome de Convidado: 1 a 20 caracteres após `trim`. Nome da Festa: 1 a 40 após `trim`.
- Prazos: resultado 10 s; Anfitrião perde o posto com 10 min desconectado; Festa sem ninguém conectado por 2 h é apagada.
- Reações: positivas `👏 🔥 ❤️ 🎉 🤩 🙌` (+1), negativas `👎 😴 🍅` (−1), 5 por Convidado por Apresentação.
- Commits em branch (`feat/v1`), nunca direto na `main`. Um commit por tarefa, no mínimo.
- Fora de escopo: tudo da seção 12 do briefing.

## Decisões que o briefing deixou em aberto

- **Identidade do Convidado.** O servidor emite um `token` (`randomUUID`) ao entrar; o localStorage guarda `{code, name, token}`. Reconectar usa o token; entrar com nome já usado é erro `name_taken`. Sem isso não dá para distinguir reconexão de nome duplicado.
- **Contagem "prepare-se".** É local do Telão (5 s ao receber uma Apresentação nova). O servidor não tem fase de contagem. Fases: `idle | playing | results | ended`.
- **Aviso de erro do player.** É local do Telão (faixa por 4 s), porque é o próprio Telão que detecta o erro.
- **Verificação de incorporação.** oEmbed (`https://www.youtube.com/oembed?url=…&format=json`): 200 = aceita, 401 = bloqueado, outro = indisponível. Também fornece título e canal, sem depender do `youtubei.js`.
- **Resultados bloqueados na busca.** A busca não informa se o vídeo é bloqueado; nada aparece desabilitado. A recusa acontece ao criar o Pedido.
- **Sem debounce e sem número de sequência.** WebSocket já entrega em ordem.
- **Vez de um Convidado.** Quem canta sai da Fila ao começar; por isso pode fazer novo Pedido durante a própria Apresentação.
- **Troca de Anfitrião.** Avaliada quando o timer de 10 min dispara e a cada conexão de Convidado. Se ninguém estiver conectado, o posto fica onde está.

## Review Focus

1. Mensagem WebSocket malformada (JSON inválido, `type` desconhecido, campo faltando): o servidor responde `error: bad_message` e continua de pé. Teste na Tarefa 6.
2. `song:ended` atrasado ou duplicado (Telão antigo, clique duplo): ignorado quando o `performanceId` não bate. Teste na Tarefa 3.
3. Código digitado em minúsculas ou com espaços (`" ab2c "`): normalizado para `AB2C`. Teste na Tarefa 6.
4. Nomes que só diferem por caixa ou espaços (`"Ana"` e `" ana "`): tratados como o mesmo nome; nome só de espaços é inválido. Teste na Tarefa 2.
5. YouTube fora do ar ou `youtubei.js` quebrado: a busca devolve 502 com erro legível e o Pedido devolve `video_unavailable`; nada trava. Testes na Tarefa 5 e na Tarefa 6.

---

### Task 1: Estrutura dos workspaces e contrato compartilhado

**Files:**
- Create: `package.json` (raiz), `.gitignore`, `.nvmrc` (`24`), `tsconfig.base.json`
- Create: `shared/package.json`, `shared/src/index.ts`
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/src/config.ts`, `backend/src/app.ts`, `backend/src/main.ts`
- Create: `frontend/` (via Angular CLI), `frontend/proxy.conf.json`
- Test: `backend/test/config.test.ts`, `backend/test/app.test.ts`

**Interfaces:**
- Produces: todos os tipos abaixo; `loadConfig(env): Config`; `createApp(deps: AppDeps): Express`.

- [ ] **Step 1: Raiz.** `package.json` com `"workspaces": ["shared","backend","frontend"]`, `"type": "module"`, scripts `typecheck` e `test` (`npm run <x> --workspaces --if-present`), `build` (`npm run build -w frontend`), `start` (`npm start -w backend`), `dev:back`, `dev:front`.

- [ ] **Step 2: `shared/src/index.ts`** com exatamente este contrato:

```ts
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const POSITIVE_EMOJIS = ['👏', '🔥', '❤️', '🎉', '🤩', '🙌'] as const;
export const NEGATIVE_EMOJIS = ['👎', '😴', '🍅'] as const;
export const REACTIONS_PER_PERFORMANCE = 5;

export type Phase = 'idle' | 'playing' | 'results' | 'ended';

export interface Song { videoId: string; title: string; channel: string }
export interface SearchResult extends Song { durationLabel: string | null }

export interface GuestView {
  id: string; name: string; connected: boolean; isHost: boolean;
  bestScore: number | null; reactionsLeft: number;
}
export interface RequestView { id: string; guestId: string; song: Song }
/** `score` só é diferente de null na fase `results`. */
export interface PerformanceView { id: string; guestId: string; song: Song; score: number | null }
export interface RankingEntry { guestId: string; name: string; bestScore: number }

export interface PartyState {
  code: string; name: string | null; phase: Phase;
  guests: GuestView[]; queue: RequestView[];
  performance: PerformanceView | null; ranking: RankingEntry[];
}

export type ErrorCode =
  | 'bad_message' | 'party_not_found' | 'party_ended'
  | 'name_invalid' | 'name_taken' | 'party_name_required' | 'guest_not_found'
  | 'forbidden' | 'request_not_found' | 'video_unavailable' | 'video_not_embeddable'
  | 'not_playing' | 'own_performance' | 'no_reactions_left' | 'invalid_emoji';

export type ClientMessage =
  | { type: 'stage:open'; code?: string }
  | { type: 'party:peek'; code: string }
  | { type: 'guest:join'; code: string; name: string; partyName?: string }
  | { type: 'guest:resume'; code: string; token: string }
  | { type: 'request:set'; video: string }          // id do vídeo ou link do YouTube
  | { type: 'request:remove'; requestId: string }
  | { type: 'reaction:send'; emoji: string }
  | { type: 'performance:skip' }
  | { type: 'party:end' }
  | { type: 'song:ended'; performanceId: string }
  | { type: 'song:error'; performanceId: string };

export type ServerMessage =
  | { type: 'stage:ready'; code: string }
  | { type: 'stage:replaced' }
  | { type: 'party:info'; code: string; name: string | null; hasHost: boolean }
  | { type: 'guest:joined'; guestId: string; token: string }
  | { type: 'state'; state: PartyState }
  | { type: 'reaction'; guestName: string; emoji: string; positive: boolean }
  | { type: 'error'; code: ErrorCode };
```

- [ ] **Step 3: Testes do backend que falham.** `config.test.ts`: `loadConfig({})` devolve `{ port: 3000, staticDir: null }`; `loadConfig({ PORT: 'abc' })` lança `ConfigError`. `app.test.ts` (supertest): `GET /api/health` devolve 200 `{ ok: true }`.

- [ ] **Step 4: Rodar e ver falhar.** `npm test -w backend` → FAIL (módulos inexistentes).

- [ ] **Step 5: Implementar.** `config.ts`: schema zod com `PORT` (coerce, padrão 3000) e `STATIC_DIR` (opcional); `Config = { port: number; staticDir: string | null }`; `class ConfigError extends Error`. `app.ts`: `interface AppDeps { config: Config; youtube: YouTube }` (o tipo `YouTube` vem da Tarefa 5; por ora declare `youtube?: unknown`) e `createApp(deps)` com `/api/health`. `main.ts`: `loadConfig(process.env)`, `ConfigError` encerra com código 1, `http.createServer(app).listen(port)`. Scripts do backend: `dev` = `tsx watch --env-file-if-exists=.env src/main.ts`, `start` = `tsx src/main.ts`, `test` = `vitest run`, `typecheck` = `tsc --noEmit`.

- [ ] **Step 6: Frontend.** `npx @angular/cli@22 new frontend --style=less --ssr=false --skip-git --routing --skip-install` na raiz; adicionar `@solta-a-voz/shared` como dependência de workspace; `proxy.conf.json` encaminhando `/api` e `/ws` (`"ws": true`) para `http://localhost:3000`; `start` = `ng serve --proxy-config proxy.conf.json`; `.prettierrc` com `printWidth: 100`, `singleQuote: true`.

- [ ] **Step 7: Verificar.** `npm install && npm run typecheck && npm test` → tudo passa; `npm run build` gera `frontend/dist`.

- [ ] **Step 8: Commit.** `chore: estrutura de workspaces, contrato compartilhado e esqueleto`

---

### Task 2: `Party`: entrada, reconexão e Anfitrião

**Files:**
- Create: `backend/src/party/party.ts`, `backend/src/party/code.ts`
- Test: `backend/test/party-guests.test.ts`, `backend/test/code.test.ts`

**Interfaces:**
- Produces:
  - `generateCode(isTaken: (code: string) => boolean): string`
  - `normalizeCode(input: string): string` (trim + maiúsculas)
  - `class PartyError extends Error { constructor(readonly code: ErrorCode) }`
  - `class Party { constructor(code: string); readonly code: string;`
    `join(name: string, partyName: string | undefined, now: number): { guestId: string; token: string };`
    `resume(token: string, now: number): { guestId: string };`
    `disconnect(guestId: string, now: number): void;`
    `reassignHostIfDue(now: number): boolean;`
    `hostDisconnectedAt(): number | null;`
    `toState(): PartyState }`
  - `export const HOST_GRACE_MS = 10 * 60 * 1000`

- [ ] **Step 1: Testes que falham** (`party-guests.test.ts`), um `it` por linha:
  - primeiro `join('Ana', 'Niver da Ana', 0)` vira Anfitrião; `toState().name === 'Niver da Ana'`; `guests[0].isHost === true`.
  - primeiro `join('Ana', undefined, 0)` lança `party_name_required`.
  - segundo `join('Bia', 'Outra', 1)` entra como Convidado e o nome da Festa não muda.
  - `join(' ana ', …)` com `Ana` presente lança `name_taken`.
  - `join('   ', …)` e nome com 21 caracteres lançam `name_invalid`; nome com 20 passa e é guardado com `trim`.
  - `resume(token)` marca `connected: true` e devolve o mesmo `guestId`; token desconhecido lança `guest_not_found`.
  - `disconnect` marca `connected: false`.
  - Anfitrião desconectado em `t=0`: `reassignHostIfDue(HOST_GRACE_MS - 1)` devolve `false`; em `HOST_GRACE_MS`, o posto vai para o Convidado conectado há mais tempo (o que reconectou por último não é o escolhido).
  - Anfitrião que reconecta antes do prazo e desconecta de novo: o prazo conta a partir da última desconexão.
  - prazo vencido sem ninguém conectado: devolve `false`; o Anfitrião antigo que volta continua Anfitrião.
  - Anfitrião que perdeu o posto e volta: continua Convidado comum.
  - `code.test.ts`: `generateCode` devolve 4 caracteres do `CODE_ALPHABET`; com `isTaken` verdadeiro nas duas primeiras chamadas, tenta de novo; `normalizeCode(' ab2c ') === 'AB2C'`.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w backend -- party-guests code` → FAIL.

- [ ] **Step 3: Implementar.** `code.ts` com `randomInt` de `node:crypto`. `Party` guarda Convidados em um array na ordem de entrada, cada um com `id`, `token` (ambos `randomUUID`), `name`, `connectedSince: number | null`, `disconnectedAt: number | null`, `bestScore: null`. Comparação de nome: `trim().toLocaleLowerCase('pt-BR')`. `toState()` devolve `queue: []`, `performance: null`, `ranking: []`, `phase: 'idle'` e `reactionsLeft: 5` até as próximas tarefas.

- [ ] **Step 4: Rodar e ver passar.** Mesmo comando → PASS.

- [ ] **Step 5: Commit.** `feat(backend): entrada, reconexão e troca de Anfitrião`

---

### Task 3: `Party`: Fila, Pedidos e ciclo da Apresentação

**Files:**
- Modify: `backend/src/party/party.ts`
- Test: `backend/test/party-queue.test.ts`

**Interfaces:**
- Consumes: `Party`, `PartyError` da Tarefa 2.
- Produces (métodos de `Party`):
  - `setRequest(guestId: string, song: Song): void`
  - `removeRequest(actorId: string, requestId: string): void`
  - `finishSong(performanceId: string): boolean` (vai para `results`; `false` se ignorado)
  - `failSong(performanceId: string): boolean` (avança sem Nota)
  - `skip(actorId: string): void` (só Anfitrião)
  - `advance(): void` (de `results` para a próxima Apresentação ou `idle`)
  - `end(actorId: string): void` (só Anfitrião; fase `ended`)

- [ ] **Step 1: Testes que falham:**
  - Fila vazia e `idle`: `setRequest` inicia a Apresentação na hora (`phase: 'playing'`, `queue: []`, `performance.guestId` do autor).
  - com Apresentação em andamento, Pedidos de B e C entram na Fila em ordem de chegada.
  - B troca de música: mesmo `requestId`, mesma posição, `song` nova.
  - o Cantor faz novo Pedido durante a própria Apresentação: entra no fim da Fila.
  - `removeRequest` pelo dono remove; por outro Convidado lança `forbidden`; pelo Anfitrião remove; id inexistente lança `request_not_found`.
  - `finishSong(idCerto)` → `phase: 'results'` e `true`; `finishSong(idErrado)` e chamada repetida → `false`, estado intacto.
  - `advance()` em `results` com Fila: próxima Apresentação com `id` novo; sem Fila: `idle` e `performance: null`. `advance()` fora de `results` não faz nada.
  - `failSong(idCerto)` passa direto para a próxima, sem `results` e sem alterar `bestScore`.
  - `skip` por não Anfitrião lança `forbidden`; pelo Anfitrião em `playing` ou em `results` avança; em `idle` não faz nada.
  - Cantor desconectado: a Apresentação começa mesmo assim.
  - `end` por não Anfitrião lança `forbidden`; pelo Anfitrião → `phase: 'ended'`, `performance: null`, `queue: []`. Depois disso `join`, `setRequest` e `skip` lançam `party_ended`.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w backend -- party-queue` → FAIL.

- [ ] **Step 3: Implementar** os métodos acima. A Apresentação é criada tirando o primeiro Pedido da Fila, com `id` próprio (`randomUUID`).

- [ ] **Step 4: Rodar e ver passar.** `npm test -w backend` → PASS (inclui a Tarefa 2).

- [ ] **Step 5: Commit.** `feat(backend): Fila, Pedidos e ciclo da Apresentação`

---

### Task 4: `Party`: Reações, Nota, Ranking

**Files:**
- Modify: `backend/src/party/party.ts`
- Test: `backend/test/party-reactions.test.ts`

**Interfaces:**
- Produces: `react(guestId: string, emoji: string): { guestName: string; emoji: string; positive: boolean }`; `toState()` passa a preencher `reactionsLeft`, `performance.score`, `bestScore` e `ranking`.

- [ ] **Step 1: Testes que falham:**
  - `react` com `🔥` devolve `positive: true`; com `🍅`, `false`; com `😀` lança `invalid_emoji`.
  - fora de `playing` lança `not_playing`; pelo Cantor lança `own_performance`.
  - a sexta Reação do mesmo Convidado lança `no_reactions_left`; `reactionsLeft` cai de 5 a 0 e volta a 5 na Apresentação seguinte.
  - durante `playing`, `performance.score === null` mesmo com Reações enviadas.
  - após `finishSong`: `score` = positivas − negativas (caso `2 × 🔥` e `3 × 👎` → `-1`).
  - `bestScore` do Cantor guarda a maior Nota entre as Apresentações dele (`-1` e depois `4` → `4`; `4` e depois `1` → `4`).
  - `failSong` e `skip` em `playing` não mudam `bestScore`.
  - `ranking` em ordem decrescente de `bestScore`, só com quem já tem Nota; em empate, vem primeiro quem alcançou a Nota antes.
  - `ranking` continua preenchido em `ended`.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w backend -- party-reactions` → FAIL.

- [ ] **Step 3: Implementar.** Contador de Reações por Convidado dentro da Apresentação atual; soma acumulada na Apresentação.

- [ ] **Step 4: Rodar e ver passar.** `npm test -w backend` → PASS.

- [ ] **Step 5: Commit.** `feat(backend): Reações, Nota e Ranking`

---

### Task 5: YouTube: busca, link colado e verificação de incorporação

**Files:**
- Create: `backend/src/youtube.ts`
- Modify: `backend/src/app.ts`
- Test: `backend/test/youtube.test.ts`, `backend/test/search.test.ts`

**Interfaces:**
- Produces:
  - `parseVideoId(input: string): string | null`
  - `type VideoLookup = { ok: true; song: Song } | { ok: false; reason: 'video_unavailable' | 'video_not_embeddable' }`
  - `interface YouTube { search(query: string): Promise<SearchResult[]>; lookup(videoId: string): Promise<VideoLookup> }`
  - `createYouTube(deps?: { fetch?: typeof fetch }): YouTube`
  - `GET /api/search?q=` → 200 `SearchResult[]`, 400 se `q` vazio ou maior que 100, 502 `{ error: 'search_failed' }` se a busca lançar.

- [ ] **Step 1: Testes que falham.**
  - `parseVideoId`: aceita `dQw4w9WgXcQ`, `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10`, `https://youtu.be/dQw4w9WgXcQ?si=x`, `https://m.youtube.com/watch?v=dQw4w9WgXcQ`, `https://www.youtube.com/shorts/dQw4w9WgXcQ`; devolve `null` para `''`, `'abc'` e `https://vimeo.com/123`.
  - `lookup` com `fetch` falso: 200 `{ title: 'T', author_name: 'C' }` → `{ ok: true, song: { videoId, title: 'T', channel: 'C' } }`; 401 → `video_not_embeddable`; 404 → `video_unavailable`; `fetch` que rejeita → `video_unavailable`.
  - `search.test.ts` com `YouTube` falso: resposta 200 repassa a lista; `q` ausente → 400; `q` com 101 caracteres → 400; `search` que rejeita → 502.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w backend -- youtube search` → FAIL.

- [ ] **Step 3: Implementar.** `search` usa `Innertube.create()` (instância única, criada sob demanda) e `yt.search(`${query} karaoke`, { type: 'video' })`, mapeando até 20 resultados para `SearchResult`. `lookup` usa o oEmbed com `AbortSignal.timeout(5000)`. Trocar `youtube?: unknown` de `AppDeps` por `youtube: YouTube`; `main.ts` passa `createYouTube()`.

- [ ] **Step 4: Rodar e ver passar.** `npm test -w backend` → PASS.

- [ ] **Step 5: Conferir contra o YouTube real.** Subir `npm run dev:back` e chamar `GET /api/search?q=evidencias`: lista não vazia. Em um script descartável, `lookup` de um vídeo comum devolve `ok: true`. Procurar um vídeo com incorporação desativada e confirmar `video_not_embeddable`. Se o oEmbed não devolver 401 nesse caso, trocar o corpo de `lookup` por `yt.getBasicInfo(id)` lendo `playability_status.embeddable`, mantendo a assinatura e os testes de contrato.

- [ ] **Step 6: Commit.** `feat(backend): busca no YouTube e verificação de incorporação`

---

### Task 6: `PartyHub` e servidor WebSocket

**Files:**
- Create: `backend/src/party/hub.ts`, `backend/src/party/messages.ts`, `backend/src/ws-server.ts`
- Modify: `backend/src/main.ts`
- Test: `backend/test/hub.test.ts`, `backend/test/ws-server.test.ts`

**Interfaces:**
- Consumes: `Party`, `generateCode`, `normalizeCode`, `YouTube`, `parseVideoId`.
- Produces:
  - `parseClientMessage(raw: string): ClientMessage | null` (zod; `null` para qualquer coisa inválida)
  - `interface Conn { send(msg: ServerMessage): void; close(): void }`
  - `class PartyHub { constructor(deps: { youtube: YouTube }); handle(conn: Conn, msg: ClientMessage): Promise<void>; disconnect(conn: Conn): void; dispose(): void }`
  - `attachWebSocket(server: http.Server, hub: PartyHub): void` (caminho `/ws`)
  - `export const RESULTS_MS = 10_000; export const PARTY_IDLE_MS = 2 * 60 * 60 * 1000`

- [ ] **Step 1: Testes do hub que falham** (`Conn` falso que acumula mensagens, `vi.useFakeTimers()`, `YouTube` falso):
  - `stage:open` sem código cria a Festa: recebe `stage:ready` com código de 4 caracteres e depois `state`.
  - `stage:open` com código inexistente → `error: party_not_found`.
  - segundo `stage:open` no mesmo código: o primeiro recebe `stage:replaced` e é fechado; só o segundo recebe os `state` seguintes.
  - `party:peek` com `' ab2c '` em minúsculas encontra a Festa `AB2C`; devolve `hasHost: false` antes do primeiro `guest:join` e `true` depois.
  - `guest:join` devolve `guest:joined` ao autor e `state` a todos (Telão e Convidados).
  - `guest:resume` em segunda conexão com o mesmo token: a conexão antiga é fechada e a nova passa a receber `state`.
  - mensagem de Convidado (`request:set`) vinda de conexão que não entrou → `error: forbidden`.
  - `request:set` com link válido chama `youtube.lookup` e inicia a Apresentação; com `lookup` bloqueado → `error: video_not_embeddable` só para o autor; com texto que não é vídeo → `video_unavailable`; com `lookup` que rejeita → `video_unavailable`.
  - `reaction:send` válido: o Telão recebe `reaction` com `guestName`; os celulares não recebem; todos recebem `state` com `reactionsLeft` atualizado.
  - `PartyError` vira `error` com o mesmo código, só para o autor.
  - `song:ended` e `song:error` só valem vindos da conexão do Telão; de um celular → `forbidden`.
  - após `song:ended`, o estado fica em `results`; passados `RESULTS_MS`, o hub avança e transmite. `performance:skip` durante `results` avança na hora e o timer antigo não avança de novo.
  - Anfitrião desconecta; passados `HOST_GRACE_MS`, o hub transmite `state` com o novo Anfitrião.
  - Festa sem nenhuma conexão por `PARTY_IDLE_MS` é apagada (`stage:open` com o código → `party_not_found`); com uma conexão ativa, não é.
  - `party:end`: todos recebem `state` com `phase: 'ended'`.

- [ ] **Step 2: Testes do adaptador que falham** (`ws-server.test.ts`, servidor HTTP real em porta 0 e cliente `ws`):
  - enviar `'isto não é json'`, `'{"type":"nada"}'` e `'{"type":"guest:join"}'`: cada um recebe `error: bad_message`, a conexão segue aberta e um `stage:open` posterior funciona.
  - fechar o socket chama `hub.disconnect` (o `state` seguinte mostra o Convidado com `connected: false`).

- [ ] **Step 3: Rodar e ver falhar.** `npm test -w backend -- hub ws-server` → FAIL.

- [ ] **Step 4: Implementar.** O hub mantém `Map<code, { party, stage: Conn | null, guests: Map<Conn, guestId>, resultsTimer, hostTimer, emptySince }>` e um `Map<Conn, …>` reverso. Depois de cada mutação, envia `state` a todas as conexões da Festa. Uma varredura por `setInterval` de 60 s apaga Festas com `emptySince` vencido; `dispose()` limpa todos os timers. `ws-server.ts` usa `WebSocketServer({ server, path: '/ws', maxPayload: 4096 })` e envia `error: bad_message` quando `parseClientMessage` devolve `null`.

- [ ] **Step 5: Rodar e ver passar.** `npm test -w backend && npm run typecheck -w backend` → PASS.

- [ ] **Step 6: Commit.** `feat(backend): PartyHub e WebSocket`

---

### Task 7: Frontend: tema, conexão e tela inicial

**Files:**
- Create: `frontend/src/theme/tokens.less`, `frontend/src/styles.less`
- Create: `frontend/src/app/realtime/party-socket.service.ts` (+ `.spec.ts`)
- Create: `frontend/src/app/guest/guest-session.service.ts` (+ `.spec.ts`)
- Create: `frontend/src/app/realtime/error-messages.ts`
- Create: `frontend/src/app/pages/home/home.page.ts` (+ `.less`, `.spec.ts`)
- Modify: `frontend/src/app/app.routes.ts`, `frontend/src/index.html`

**Interfaces:**
- Produces:
  - `PartySocketService` (`providedIn: 'root'`): `state: Signal<PartyState | null>`, `connected: Signal<boolean>`, `lastError: Signal<ErrorCode | null>`, `replaced: Signal<boolean>`; `connect(hello: () => ClientMessage): void` (reenvia `hello()` a cada reconexão); `send(msg: ClientMessage): void`; `messages$: Observable<ServerMessage>`; `close(): void`.
  - `GuestSessionService`: `load(): { code: string; name: string; token: string } | null`, `save(session)`, `clear()`. Chave `solta-a-voz.session`.
  - `errorMessage(code: ErrorCode): string` (textos em pt-BR, um por código).
  - Rotas: `''` → `HomePage`; `'tv/:code'` e `'festa/:code'` com `loadComponent` (lazy).

- [ ] **Step 1: Specs que falham.**
  - `guest-session`: `save` e `load` devolvem o mesmo objeto; `load` com JSON corrompido no localStorage devolve `null`; `clear` remove.
  - `party-socket` (com `WebSocket` falso injetado por token): ao abrir, envia `hello()`; mensagem `state` atualiza o signal; ao fechar, reconecta após 1 s e reenvia `hello()` (atrasos 1 s, 2 s, 5 s, com teto em 5 s); após `stage:replaced`, marca `replaced` e não reconecta; `error` preenche `lastError`.
  - `home`: digitar `ab2c` e confirmar navega para `/festa/AB2C`; código com menos de 4 caracteres mantém o botão desabilitado.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w frontend` → FAIL.

- [ ] **Step 3: Tema.** `tokens.less` com: `@bg: #0b0616; @panel: #170d2b; @panel-2: #22143d; @line: #3a2663; @text: #f6f1ff; @text-soft: #b3a5d1; @gold: #ffc93c; @pink: #ff4f9a; @cyan: #3de0ff; @radius-card: 1.5rem`. Fundo com dois `radial-gradient` fixos (roxo no canto superior esquerdo, vinho no inferior direito). Fontes Baloo 2 (títulos, 800) e Nunito (corpo) pelo Google Fonts no `index.html`. Classes globais `.btn-primary` (gradiente 135° de `@gold` para laranja, com brilho) e `.card`. Bloco `@media (prefers-reduced-motion: reduce)` zerando `animation` e `transition`. Marca própria: só o nome "Solta a Voz" em texto, sem mascote.

- [ ] **Step 4: Implementar services e a `HomePage`.** A URL do socket é `(location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/ws'`. `HomePage`: botão "Abrir a festa no Telão" (navega para `/tv/nova`) e campo do Código da festa com botão "Entrar".

- [ ] **Step 5: Rodar e ver passar.** `npm test -w frontend && npm run typecheck -w frontend` → PASS.

- [ ] **Step 6: Commit.** `feat(frontend): tema, conexão em tempo real e tela inicial`

---

### Task 8: Frontend: tela do celular (`/festa/:code`)

**Files:**
- Create: `frontend/src/app/pages/party/party.page.ts` (+ `.less`, `.spec.ts`)
- Create: `frontend/src/app/pages/party/join-form.component.ts`, `search-panel.component.ts`, `queue-list.component.ts`, `reaction-pad.component.ts`, `host-controls.component.ts`, `podium.component.ts`
- Create: `frontend/src/app/pages/party/search.service.ts` (+ `.spec.ts`)

**Interfaces:**
- Consumes: `PartySocketService`, `GuestSessionService`, `errorMessage`, tipos de `shared`.
- Produces: `SearchService.search(query: string): Promise<SearchResult[]>` (`GET /api/search`); `PodiumComponent` com `input ranking: RankingEntry[]` (reutilizado na Tarefa 9, mostra os 3 primeiros).

- [ ] **Step 1: Specs que falham** (`party.page.spec.ts`, com `PartySocketService` falso):
  - sem sessão salva: envia `party:peek`; com `party:info` de `hasHost: false`, o formulário mostra os campos "Nome da festa" e "Seu nome"; com `hasHost: true`, só "Seu nome".
  - com sessão salva para o mesmo código: envia `guest:resume` e não mostra o formulário; se vier `error: guest_not_found`, limpa a sessão e mostra o formulário.
  - ao receber `guest:joined`, salva `{ code, name, token }`.
  - `error: name_taken` mostra "Já tem alguém com esse nome nesta festa. Escolha outro."
  - `error: party_not_found` mostra aviso e link para a tela inicial.
  - botões de Reação: aparecem só em `playing` e quando o Convidado não é o Cantor; mostram "Restam N"; ficam desabilitados com `reactionsLeft === 0`.
  - controles do Anfitrião ("Pular", "Encerrar a festa", remover qualquer Pedido) aparecem só para `isHost`; "Encerrar a festa" pede confirmação antes de enviar `party:end`.
  - colar um link no campo de busca e confirmar envia `request:set` com o link, sem chamar a busca.
  - `phase: 'ended'`: mostra o Pódio e limpa a sessão.
  - `connected() === false`: mostra a faixa "Reconectando…".

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w frontend` → FAIL.

- [ ] **Step 3: Implementar.** Página com três estados: entrar, festa em andamento, encerrada. Em andamento: cartão do Cantor atual, "Seu pedido" (com "Trocar" e "Remover"), busca (campo, lista com miniatura `https://i.ytimg.com/vi/{videoId}/mqdefault.jpg`, título, canal, duração), Fila e Reações. Texto digitado que `parseVideoId` reconheceria não é tratado no cliente: se começa com `http`, vai direto em `request:set`. Só animações CSS.

- [ ] **Step 4: Rodar e ver passar.** `npm test -w frontend && npm run typecheck -w frontend` → PASS.

- [ ] **Step 5: Commit.** `feat(frontend): tela do celular`

---

### Task 9: Frontend: Telão (`/tv/:code`) sem three.js

**Files:**
- Create: `frontend/src/app/pages/stage/stage.page.ts` (+ `.less`, `.spec.ts`)
- Create: `frontend/src/app/pages/stage/youtube-player.component.ts`, `qr-code.component.ts`, `stage-sidebar.component.ts`, `results-card.component.ts`

**Interfaces:**
- Consumes: `PartySocketService`, `PodiumComponent`, tipos de `shared`.
- Produces: `YoutubePlayerComponent` com `input videoId: string`, `input playToken: string` (muda a cada Apresentação e força recomeço), `output ended`, `output failed`; `QrCodeComponent` com `input url: string`, `input size: number`.

- [ ] **Step 1: Specs que falham** (`stage.page.spec.ts`, socket e player falsos, timers falsos):
  - em `/tv/nova`: o clique em "Abrir a festa no Telão" envia `stage:open` sem código; ao receber `stage:ready`, troca a URL para `/tv/{code}` sem recarregar.
  - em `/tv/AB2C`: mostra "Retomar a festa"; o clique envia `stage:open` com `code: 'AB2C'`; nada é enviado antes do clique.
  - `phase: 'idle'`: QR Code grande, Código da festa e Ranking visíveis; player ausente.
  - Apresentação nova: mostra "Prepare-se, {nome do Cantor}!" por 5 s e só então monta o player.
  - `ended` do player envia `song:ended` com o `performanceId` atual; `failed` envia `song:error` e mostra a faixa "Esse vídeo não pôde ser reproduzido. Pulando…" por 4 s.
  - player que não começa a tocar em 15 s envia `song:error`.
  - `phase: 'results'`: mostra o nome do Cantor e a Nota; `phase: 'ended'`: mostra o Pódio.
  - `replaced() === true`: mostra "O Telão foi aberto em outro lugar." e desmonta o player.
  - a URL do QR Code é `{location.origin}/festa/{code}`.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w frontend` → FAIL.

- [ ] **Step 3: Implementar.** `YoutubePlayerComponent` carrega `https://www.youtube.com/iframe_api` uma única vez e cria `YT.Player` com `playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1 }`; `onStateChange` com `YT.PlayerState.ENDED` emite `ended`; `onError` emite `failed`. `QrCodeComponent` usa `QRCode.toCanvas` do pacote `qrcode`. O clique inicial também chama `document.documentElement.requestFullscreen()` (falha ignorada). Durante a Apresentação: vídeo em tela cheia e, em um canto, QR Code pequeno, nome do Cantor e os 3 próximos da Fila.

- [ ] **Step 4: Rodar e ver passar.** `npm test -w frontend && npm run typecheck -w frontend` → PASS.

- [ ] **Step 5: Commit.** `feat(frontend): Telão com player, Fila, resultado e Pódio`

---

### Task 10: Telão: Reações e confete com three.js

**Files:**
- Create: `frontend/src/app/pages/stage/reaction-layer.component.ts` (+ `.spec.ts`), `frontend/src/app/pages/stage/reaction-queue.ts` (+ `.spec.ts`), `confetti.component.ts`
- Modify: `frontend/src/app/pages/stage/stage.page.ts`

**Interfaces:**
- Consumes: `PartySocketService.messages$` (mensagens `reaction`).
- Produces: `class ReactionQueue { constructor(max: number); add(r: { guestName: string; emoji: string; positive: boolean }, now: number): FlyingReaction | null; tick(now: number): FlyingReaction[] }` com `FlyingReaction = { id: number; emoji: string; guestName: string; positive: boolean; x: number; bornAt: number }`; `export const REACTION_LIFETIME_MS = 3000; export const MAX_REACTIONS_ON_SCREEN = 40`.

- [ ] **Step 1: Specs que falham.**
  - `reaction-queue`: `add` devolve item com `x` entre 0 e 1; com 40 itens vivos, `add` devolve `null`; `tick(bornAt + 3000)` remove o item; `tick` antes disso mantém.
  - `reaction-layer`: com `matchMedia('(prefers-reduced-motion: reduce)')` verdadeiro, não cria `WebGLRenderer` e mostra a Reação como texto estático por 3 s.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w frontend -- reaction` → FAIL.

- [ ] **Step 3: Implementar.** Uma cena com câmera ortográfica sobre o vídeo (`pointer-events: none`, fundo transparente). Cada Reação é um `Sprite` com `CanvasTexture` desenhando o emoji e o nome em uma pílula; positivas sobem do rodapé, negativas caem do topo, em 3 s. Texturas e materiais são descartados (`dispose`) ao sair. `ConfettiComponent` usa a mesma técnica com `Points` e roda só na fase `results` com Nota maior que zero. O renderizador para (`cancelAnimationFrame`) quando não há nada na tela.

- [ ] **Step 4: Rodar e ver passar.** `npm test -w frontend` → PASS. Conferir no build (`npm run build`) que three.js está só no chunk lazy do Telão.

- [ ] **Step 5: Commit.** `feat(frontend): Reações e confete no Telão`

---

### Task 11: Serviço único e verificação de ponta a ponta

**Files:**
- Modify: `backend/src/app.ts`, `backend/test/app.test.ts`
- Create: `README.md`

**Interfaces:**
- Consumes: `Config.staticDir`.

- [ ] **Step 1: Testes que falham** (`app.test.ts`, com diretório temporário contendo `index.html`):
  - `GET /` e `GET /festa/AB2C` devolvem o `index.html`.
  - `GET /api/inexistente` devolve 404 em JSON, não o `index.html`.
  - com `staticDir: null`, `GET /` devolve 404.

- [ ] **Step 2: Rodar e ver falhar.** `npm test -w backend -- app` → FAIL.

- [ ] **Step 3: Implementar.** `express.static(staticDir)` e fallback para `index.html` em qualquer `GET` fora de `/api` e `/ws`. `start` da raiz define `STATIC_DIR=frontend/dist/frontend/browser`.

- [ ] **Step 4: Rodar tudo.** `npm run typecheck && npm test && npm run build` → PASS.

- [ ] **Step 5: Verificação manual** com `npm start`, uma aba como Telão e duas janelas anônimas como celulares:
  1. Telão abre a Festa e mostra QR Code e Código.
  2. O primeiro celular informa nome da Festa e nome, e vira Anfitrião; o segundo informa só o nome; nome repetido é recusado.
  3. Pedido por busca e por link colado; o vídeo toca só no Telão após a contagem.
  4. Reações do segundo celular voam no Telão; o contador vai de 5 a 0; o Cantor não vê os botões.
  5. Fim do vídeo: resultado por 10 s e a próxima Apresentação começa sozinha.
  6. Anfitrião pula, remove Pedido de outro e encerra; o Pódio aparece nas três telas.
  7. Recarregar o Telão em `/tv/{code}`: retoma e o vídeo recomeça. Abrir um segundo Telão desliga o primeiro.
  8. Recarregar um celular: volta sem pedir o nome.
  9. Pedido de vídeo com incorporação desativada: recusado com aviso.
  10. Sistema com "reduzir movimento" ligado: sem animações.

- [ ] **Step 6: README** com requisitos (Node 24), `npm install`, desenvolvimento (`npm run dev:back` e `npm run dev:front`; para testar com celular de verdade, `ng serve --host 0.0.0.0` e abrir pelo IP da rede), produção (`npm run build && npm start`) e o aviso de instância única do ADR 0001.

- [ ] **Step 7: Commit.** `feat: serviço único servindo o front e README`

---

### Task 12: Imagem Docker e deploy no Cloud Run

Destino confirmado pelo usuário: Cloud Run, um serviço só, com **mínimo de 0 e máximo de 1 instância** para caber na faixa gratuita. A instância fica viva enquanto houver um WebSocket aberto (o Telão mantém um durante a Festa).

**Files:**
- Create: `Dockerfile`, `.dockerignore`
- Modify: `README.md`, `docs/adr/0001-servico-unico-com-estado-em-memoria.md`

**Interfaces:**
- Consumes: scripts `build` e `start` da raiz, `Config.port` (o Cloud Run injeta `PORT=8080`), `STATIC_DIR`.

- [ ] **Step 1: `Dockerfile`** em dois estágios sobre `node:24-slim`. Estágio `build`: copia `package*.json` da raiz e os `package.json` de `shared`, `backend` e `frontend`, roda `npm ci`, copia o resto e roda `npm run build`. Estágio final: copia `package*.json`, `node_modules`, `shared`, `backend` e `frontend/dist`; define `ENV NODE_ENV=production` e `ENV STATIC_DIR=` com o caminho real do build do Angular (conferir em `frontend/dist` após o build; a Tarefa 11 usa o mesmo valor); `USER node`; `CMD ["npm", "start", "-w", "backend"]`. O runtime usa `tsx` porque o `shared` exporta `.ts` sem build, então `tsx` fica em `dependencies` do backend.

- [ ] **Step 2: `.dockerignore`** com `node_modules`, `**/node_modules`, `**/dist`, `.git`, `.angular`, `docs`, `*.md`, `.env*`.

- [ ] **Step 3: Verificar a imagem localmente.** `docker build -t solta-a-voz .` termina sem erro. `docker run --rm -e PORT=8080 -p 8080:8080 solta-a-voz` e então: `GET http://localhost:8080/api/health` devolve `{ "ok": true }`; `GET http://localhost:8080/` devolve o `index.html`; abrir `http://localhost:8080` no navegador, clicar em "Abrir a festa no Telão" e ver o Código da festa (prova que o WebSocket funciona dentro do contêiner). Se o Docker não estiver instalado na máquina, registrar isso no relatório da tarefa em vez de declarar verificado.

- [ ] **Step 4: README**, seção "Deploy", com o comando:

```bash
gcloud run deploy solta-a-voz --source . --region us-central1 \
  --allow-unauthenticated --min-instances 0 --max-instances 1 \
  --cpu 1 --memory 512Mi --concurrency 250 --timeout 3600
```

  e estes avisos: a região precisa ser uma das cobertas pela faixa gratuita; `--max-instances 1` é obrigatório porque o estado fica em memória; o Cloud Run corta WebSocket em até 60 minutos e o cliente reconecta sozinho; a primeira visita depois de um período parado espera a instância subir; com mínimo 0, a Festa some poucos minutos depois que todos desconectam. Não executar o deploy nesta tarefa.

- [ ] **Step 5: ADR 0001.** Acrescentar em "Consequences": "No Cloud Run o serviço roda com mínimo de 0 e máximo de 1 instância. A instância só fica viva enquanto há conexão aberta; sem ninguém conectado, a Festa pode sumir antes das 2 horas previstas."

- [ ] **Step 6: Commit.** `feat: imagem Docker e instruções de deploy no Cloud Run`
