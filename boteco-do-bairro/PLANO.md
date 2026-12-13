# PLANO — Boteco do Bairro (nome provisório)

Jogo 3D cooperativo e social no navegador, passado em um bairro fictício de uma cidadezinha sergipana inspirada em Aracaju. Personagens fofos com cabeça grande, física de ragdoll engraçada, noite quente de bar. O objetivo é ser **simples, bonito e muito divertido com amigos**.

---

## 1. Stack (decisão)

| Camada | Escolha |
|---|---|
| Cliente | **Three.js + TypeScript + Vite** |
| Física | **Rapier 3D (WASM)** (`@dimforge/rapier3d-compat`) |
| Multiplayer | **Colyseus 0.18** (Node.js), salas de até 8 jogadores |
| Persistência | **SQLite** (`better-sqlite3`) atrás de uma camada `Repo` → troca por Postgres sem mexer no jogo |
| Áudio | **Howler.js** (áudio espacial simples via `pos()`) |
| UI | HTML/CSS por cima do canvas (sem framework; Preact só se a UI crescer) |
| Testes | **Vitest** (lógica compartilhada e servidor) + teste de fumaça com Playwright |
| Voz | WebRTC P2P com sinalização pelo próprio Colyseus (M7+) |

**Justificativa (5 linhas):**
1. Navegador e link pra compartilhar é o caminho mais curto até "abre aí no celular/notebook do amigo e entra na sala".
2. Three.js é maduro, leve e ótimo para low-poly estilizado; Vite dá hot reload instantâneo.
3. Rapier em WASM é rápido, determinístico e roda tanto no cliente quanto no servidor Node (mesmo código de física).
4. Colyseus resolve salas, sincronização de estado por diff e reconexão, sem infraestrutura extra.
5. SQLite no começo dispensa servidor de banco; a camada `Repo` deixa a migração para Postgres trivial quando houver deploy.

---

## 2. Arquitetura

```
┌──────────────── Navegador ────────────────┐        ┌────────────── Servidor Node ──────────────┐
│  Vite + Three.js                           │  WS    │  Colyseus                                  │
│  ├─ Render (cena, pós-processamento, LOD)  │◄──────►│  ├─ BairroRoom (1 sala = 1 bairro, ≤8)     │
│  ├─ Física local (Rapier): meu personagem, │        │  │   ├─ estado: jogadores, props, relógio, │
│  │   ragdolls, props que eu "possuo"       │        │  │   │   TV, jukebox, sinuca, eventos       │
│  ├─ Input (teclado/mouse/gamepad)          │        │  │   └─ sistemas: economia, embriaguez,     │
│  ├─ UI HTML/CSS (HUD, lojas, chat)         │        │  │       empregos, eventos aleatórios       │
│  └─ Áudio (Howler)                         │        │  ├─ SinucaSim (física 2D autoritativa)     │
└────────────────────────────────────────────┘        │  └─ Repo (SQLite → Postgres)               │
                                                      └────────────────────────────────────────────┘
                         shared/: tipos, constantes, tabelas de preço, regras puras (testáveis)
```

### Autoridade (quem manda em quê)
Para um jogo cooperativo e casual, a regra é **"o cliente manda no corpo, o servidor manda no dinheiro"**:

- **Movimento do próprio personagem**: autoridade do cliente, com validação simples no servidor (velocidade máxima, teleporte). Envio a 20 Hz e interpolação com buffer de cerca de 100 ms para os outros. Isso evita a sensação de input atrasado.
- **Ragdoll e tropeços**: simulados localmente pelo dono; os outros recebem a pose resumida (raiz + poucos ossos) e interpolam.
- **Props físicos** (garrafas, cones, cadeiras, viatura): **autoridade por posse**. Quem encosta primeiro vira dono temporário e transmite; o servidor arbitra conflitos. Props em repouso dormem e não geram tráfego.
- **Economia, inventário, embriaguez, empregos, sinuca, TV, jukebox**: **100% servidor**. O cliente só pede ("quero comprar X") e o servidor responde.
- **Sinuca**: simulação **determinística no servidor** (física 2D própria, sem Rapier), que envia a trajetória por frames para os clientes animarem. Assim todos veem a mesma tacada.

---

## 3. Estrutura de pastas

```
boteco-do-bairro/
├─ package.json            # npm workspaces: client, server, shared
├─ PLANO.md  DECISOES.md  ASSETS.md  README.md
├─ shared/
│  └─ src/
│     ├─ types.ts          # tipos de rede e de dados
│     ├─ constants.ts      # tick, limites, raio de voz…
│     ├─ catalog.ts        # itens, bebidas, preços base
│     ├─ drunk.ts          # regras puras de embriaguez (testáveis)
│     ├─ economy.ts        # rachar conta, preço dinâmico, gorjeta
│     └─ messages.ts       # enum de mensagens cliente↔servidor
├─ server/
│  └─ src/
│     ├─ index.ts          # bootstrap Colyseus + HTTP
│     ├─ rooms/BairroRoom.ts
│     ├─ schema/           # @colyseus/schema (estado sincronizado)
│     ├─ systems/          # economy, drunk, jobs, events, clock, tv, jukebox
│     ├─ sinuca/SinucaSim.ts
│     ├─ db/               # Repo, migrations SQL, sqlite.ts
│     └─ __tests__/
├─ client/
│  ├─ index.html
│  ├─ public/assets/
│  │  ├─ models/           # .glb (troca dos placeholders)
│  │  ├─ audio/
│  │  └─ tv/               # vídeos/canais da TV (trocáveis)
│  └─ src/
│     ├─ main.ts
│     ├─ core/             # Game loop, Time, Input, AssetLoader
│     ├─ render/           # Renderer, PostFX, Lights, Sky (dia/noite)
│     ├─ physics/          # Rapier world, CharacterController, Ragdoll
│     ├─ world/            # Bairro (layout), Bar, Mercadinho, Casas, Praça…
│     ├─ entities/         # Player, RemotePlayer, Prop, Viatura, NPC
│     ├─ gameplay/         # Interaction, DrunkFX, Emotes, Carry, Sinuca, TV, Jukebox
│     ├─ net/              # cliente Colyseus, interpolação, posse de props
│     ├─ ui/               # HUD, Chat, Lojas, Carteira, Menus (HTML/CSS)
│     └─ audio/
└─ tests/e2e/              # fumaça: abre, conecta, anda
```

### Placeholders → modelos `.glb`
Todo objeto visual nasce por uma **fábrica** `makeVisual('bar_balcao')`. Se existir `assets/models/bar_balcao.glb`, ele é usado; senão, gera o placeholder procedural (caixa/cápsula colorida com o mesmo tamanho). Os colisores **não** dependem do modelo: ficam definidos no código, então trocar o `.glb` não quebra a física. O `ASSETS.md` lista nome de arquivo, dimensões (m), polígonos-alvo, pivô e pontos de encaixe (`socket_mao`, `socket_cabeca`…).

---

## 4. Modelos de dados

### Persistidos (SQLite)
```sql
players      (id TEXT PK, nome, criado_em, ultimo_login,
              aparencia JSON,          -- pele, cabelo, roupa, óculos, chapéu, tênis
              carteira_centavos INT,   -- R$ do jogo, sempre inteiro em centavos
              casa_id NULL, spawn TEXT)-- 'casa' | 'praca' | 'pensao'
inventario   (player_id, item_id, qtd, PRIMARY KEY(player_id,item_id))
casas        (id PK, nome, tipo,       -- 'casa' | 'quitinete'
              dono_id NULL, aluguel_centavos, preco_compra_centavos,
              decoracao JSON)
empregos     (player_id, emprego,      -- 'garcom' | 'gcm' | 'vendedor' | …
              nivel, xp, PRIMARY KEY(player_id, emprego))
transacoes   (id PK, de_id NULL, para_id NULL, valor_centavos,
              motivo TEXT, criado_em)  -- extrato: compra, salário, pix, gorjeta, aposta
fotos        (id PK, player_id, url, criado_em)   -- M7
amizades     (a_id, b_id, status)                 -- M7
```
Identidade (M2–M6): token anônimo guardado no `localStorage` + nome. Login de verdade fica para depois.

### Estado sincronizado da sala (Colyseus schema)
```ts
BairroState {
  relogio: { minutoDoDia, dia, clima }          // 17:30 → noite → amanhecer
  jogadores: Map<sessionId, Jogador>
  props: Map<id, Prop>                          // só os acordados/alterados
  bar: { contas: Map<mesaId, Conta>, pedidos: Pedido[] }
  tv: { canal, midiaId, inicioServidorMs }      // sincronização por relógio
  jukebox: { fila: Musica[], tocandoDesdeMs }
  sinucas: Map<mesaId, MesaSinuca>
  eventoAtual?: { tipo, fimMs }
}
Jogador {
  nome, aparencia, pos, rot, anim, emprego?, uniforme?,
  alcool: number      // 0..100 (servidor), fase derivada no cliente
  ressaca: boolean, nicotina: number,
  carregando?: sessionId, carregadoPor?: sessionId,
  desmaiado: boolean
}
```

### Embriaguez (regra pura em `shared/drunk.ts`)
- `alcool` de 0 a 100. Cada bebida tem `teor` (cerveja 8, caipirinha 14, cachaça 18, dose do dia 20…).
- Fases: **sóbrio** <15, **alegre** <35, **bêbado** <60, **muito bêbado** <85, **apagado** ≥85.
- Decaimento por minuto de jogo; água, comida e café aceleram o decaimento (não zeram na hora).
- Passou de 85: vomita, desmaia por 30–60 s ou até um amigo jogar água/carregar. Pode "acordar em outro lugar".
- Pico da noite acima de 50 → ressaca no amanhecer (velocidade −15%, tela mais clara/lavada, some com água/café).
- Efeitos visuais e de controle ficam **só no cliente** e derivam da fase: oscilação de câmera, visão dupla (shader), atraso de input, tropeço probabilístico, fala arrastada no chat (filtro de texto aplicado pelo servidor, para todos verem igual).

---

## 5. Roteiro em marcos

Cada marco termina com: `npm run dev` funcionando, testes passando, README atualizado com os controles, commits pequenos.

### M1 — Bairro jogável sozinho
- Monorepo, Vite, Three.js, Rapier, lint/format, Vitest
- Rua com calçada, postes, um quarteirão, bar e praça em placeholders; céu de fim de tarde/noite fixo
- Personagem chibi procedural (cabeça, corpo, braços, pernas) com character controller, balanço ao andar, pulo, **cair em ragdoll e levantar**, empurrar props
- Câmera em terceira pessoa com colisão; teclado/mouse + gamepad
- Props: garrafas (quebram), cones, cadeiras, caixa de cerveja
- Pós-processamento leve (bloom + vinheta)
- **Pronto quando:** dá pra andar pelo bairro à noite, chutar cone, tropeçar e rir.

### M2 — Multiplayer
- Servidor Colyseus, `BairroRoom`, criar sala / entrar por link (`?sala=abc`)
- Sincronização de movimento com interpolação; ragdoll replicado; posse de props
- Chat de texto com balão sobre a cabeça; emotes (acenar, dançar, brindar, sentar, deitar)
- Brinde sincronizado: dois jogadores próximos com copo → "tim-tim!"
- **Pronto quando:** 4 abas do navegador se veem, empurram uns aos outros e conversam.

### M3 — Economia, mercadinho, bebidas, embriaguez
- SQLite + Repo; carteira persistente em centavos; extrato
- Mercadinho e balcão do bar (UI de loja); inventário; beber/comer/fumar (com aviso de saúde discreto na loja)
- Sistema de embriaguez completo (fases, efeitos, vômito, desmaio, carregar amigo nas costas, jogar água, ressaca)
- Conta da mesa + **rachar a conta**; pix entre jogadores; preço dinâmico em dia de jogo
- **Pronto quando:** a turma consegue fazer uma noite completa de bar e alguém acaba dormindo na praça.

### M4 — Sinuca, TV, jukebox
- Mesa de sinuca: simulação 2D autoritativa (bolas, tabelas, caçapas), mira com força, turnos, bola 8 simplificada, aposta opcional
- TV: `canais.json` com lista de mídias (vídeo/clipe) por canal; o servidor manda `{midiaId, inicio}` e cada cliente calcula o offset → todos veem o mesmo trecho. Canal "Futebol" com placar fictício gerado ao vivo
- Jukebox: fila, votação, pagar para furar fila; áudio espacial a partir da caixa de som
- **Pronto quando:** dá pra jogar uma partida de sinuca 1x1 apostando R$ 20 enquanto o jogo passa na TV.

### M5 — Empregos
- Infra: bater ponto, uniforme, tarefas, salário por tarefa, XP e nível
- **Garçom/garçonete**: pedidos de NPCs e jogadores → minijogo de servir (encher o copo no ponto certo) → entregar na mesa → gorjeta
- **GCM**: farda fictícia, rádio, lanterna, viatura (pode tombar). Ronda com chamados: separar confusão (minijogo de "acalmar"), acordar bêbado, levar pra casa, advertência. Tom de comédia, sem violência
- **Vendedor autônomo**: carrinho ambulante, vender para NPCs/jogadores, licença para ponto fixo, fuga leve da GCM se estiver sem licença
- NPCs simples (clientes do bar, transeuntes) com máquina de estados
- **Pronto quando:** numa sala de 4, cada um tem um emprego e um precisa do outro.

### M6 — Casas, spawn, persistência, customização
- 8 a 12 casas e pensão/quitinete; alugar/comprar; porta com chave; spawn em casa ou na praça
- Interior simples (sala e quarto) e decoração comprável
- Editor de personagem (pele, cabelo, roupa, óculos, chapéu, tênis)
- Ciclo dia/noite completo; amanhecer com ressaca; salvar tudo ao sair
- **Pronto quando:** fecho o navegador, volto amanhã e acordo na minha casa com meu dinheiro.

### M7 — Polimento e eventos
- Áudio completo (ambiente, passos, garrafa, sinuca, sotaque nos sons de UI)
- Eventos aleatórios: briga de bar engraçada, blackout, carro de som, chuva, festa surpresa, OVNI
- Câmera de selfie e álbum; lista de amigos; salas públicas/privadas
- Chat de voz por proximidade (WebRTC P2P, volume pela distância)
- Pós-processamento extra (profundidade de campo, granulado), LOD, instancing, luz pré-calculada (baked)
- Jogos extras: dominó, dardos, par ou ímpar, queda de braço

---

## 6. Desempenho (meta: 60 fps em notebook comum)
- `InstancedMesh` para garrafas, cones, postes, fios, tijolos e mesas
- Luz: 1 direcional (lua) + **poucas** luzes dinâmicas (bar, poste próximo); o resto dos postes usa emissive + lightmap/AO pré-calculado (baked)
- Sombras só da lua e só perto do jogador (cascata única, mapa 2048)
- LOD em casas e personagens remotos; ragdoll remoto vira animação simplificada longe da câmera
- Física: props dormem rápido; mundo estático com colisores simples (caixas), nunca trimesh do `.glb`
- Orçamento: < 150 draw calls, < 300 k triângulos visíveis

## 7. Tom e conteúdo
- Classificação **18+**, comédia leve. Excesso tem consequência engraçada (ressaca, vexame), não é glorificado. Sem violência gráfica.
- Dinheiro **só do jogo**: nada de compra com dinheiro real, saque ou aposta com valor real. Monetização futura apenas cosmética.
- Farda da GCM, placas, marcas e nomes são **fictícios**; nada de brasões ou insígnias oficiais.
- Humor sergipano/nordestino nas placas, nos NPCs e na UI (ex.: "Bar do Sêo Zé — Aqui o Gelo é Garantido", "Mercadinho Arretado").

## 8. Riscos e como mitigo
| Risco | Mitigação |
|---|---|
| Ragdoll ativo é caro e instável | Começo com controller cinemático + ragdoll só ao cair/ser empurrado (blend de volta), e evoluo depois |
| Física de props divergente na rede | Posse por proximidade + props dormindo; só a sinuca é determinística no servidor |
| Sincronizar vídeo da TV | Relógio do servidor + offset; tolera ±0,5 s, corrige com `currentTime` se passar disso |
| Escopo gigante | Cada marco é jogável sozinho; diversão primeiro, recurso depois |

---

## Status

- [x] **M1**: bairro jogável sozinho (ver README)
- [x] M2: multiplayer
- [x] M3: economia, mercadinho, bebidas e embriaguez
- [x] M4: sinuca, TV e jukebox
- [x] Extra: jogos de mesa (truco, dominó e damas) com fregueses bots e aposta em B$
- [x] M5: empregos (garçom, Guarda do Bairro e ambulante, moradores NPC, XP e licença salvos)
- [ ] M6: casas, spawn, persistência e customização
- [ ] M7: polimento e eventos
