# DECISÕES

Registro de escolhas feitas quando algo era ambíguo. A opção mais simples vence.

| # | Data | Decisão | Por quê |
|---|---|---|---|
| 1 | 2026-12-11 | Projeto mora em `boteco-do-bairro/` dentro do repositório do perfil | O repositório já tinha o README do perfil; a subpasta evita misturar as coisas e pode virar repositório próprio depois |
| 2 | 2026-12-11 | Monorepo com npm workspaces (`client`, `server`, `shared`) | Um `npm install` e um `npm run dev` sobem tudo; tipos compartilhados |
| 3 | 2026-12-11 | Dinheiro guardado como inteiro em **centavos** | Evita erro de arredondamento com ponto flutuante |
| 4 | 2026-12-11 | Movimento com autoridade do cliente; economia com autoridade do servidor | Jogo cooperativo e casual: responsividade importa mais que antitrapaça no movimento; o dinheiro precisa ser confiável |
| 5 | 2026-12-11 | Sinuca com física 2D própria e determinística no servidor | Todos precisam ver a mesma tacada; a mesa é plana, então 2D é mais simples e exato que Rapier |
| 6 | 2026-12-11 | Ragdoll "híbrido" (controller cinemático + ragdoll ao cair) em vez de ragdoll ativo completo | Muito mais estável e barato; entrega 90% da graça |
| 7 | 2026-12-11 | Colisores definidos no código, independentes dos `.glb` | Trocar o modelo não quebra a física |
| 8 | 2026-12-11 | Identidade anônima (token no `localStorage`) até o M6 | Sem atrito para entrar; login real fica para depois |
| 9 | 2026-12-11 | `.npmrc` com `legacy-peer-deps=true` | O npm 10 quebra (`edgesOut`) ao resolver as dependências opcionais do Vitest 4 |
| 10 | 2026-12-11 | No M1 o workspace tem só `shared` e `client`; `server` entra no M2 | Não criar código morto antes da hora |
| 11 | 2026-12-11 | Tudo fora da rua (calçada e miolo das quadras) fica na altura da calçada (0,15 m) | Um só degrau, que o character controller sobe sozinho (autostep) |
| 12 | 2026-12-11 | Props desenhados com `InstancedMesh`; cenário estático mesclado por material; cores lisas viram cor por vértice | Passou de ~1.300 para ~140 draw calls no passe principal (meta: 150). O passe de sombra soma ~155 |
| 13 | 2026-12-11 | Sombras: só da lua, `PCFShadowMap` 2048, área de 56 m seguindo o jogador | `PCFSoftShadowMap` foi removido no three r18x |
| 14 | 2026-12-11 | Postes: 4 luzes reais remanejadas para os postes mais próximos; o resto é emissive + "poça de luz" aditiva no chão | Muitas PointLights pesam no shader; o truque engana bem |
| 15 | 2026-12-11 | Colisores "finos" (postes, colunas, troncos, banquinhos) não seguram a câmera | Senão a câmera "pula" na cara do boneco a cada poste. Copas de árvore têm o efeito contrário: uma esfera que só a câmera enxerga (grupo `CAMERA`), para a câmera não ficar presa atrás das folhas |
| 16 | 2026-12-11 | Tropeço: 45% de chance ao bater **correndo** em objeto de até 25 kg; garrafa quebra com variação de velocidade > 4,5 m/s num passo; pouso acima de 12,5 m/s vira ragdoll | Valores de comédia, ajustáveis em `shared/src/constants.ts` e `rules.ts` |
| 17 | 2026-12-11 | Levantar do ragdoll só com Espaço/A (depois de ~1 s) | Deitar na calçada é parte da graça; o jogador escolhe a hora |
| 18 | 2026-12-11 | Sons do M1 sintetizados com Web Audio | Sem arquivos de áudio por enquanto; Howler.js e sons reais no M7 |
| 19 | 2026-12-11 | Relógio anda 0,5 min de jogo por segundo, sem ciclo dia/noite | O ciclo completo (com ressaca no amanhecer) é do M6 |
| 20 | 2026-12-11 | Nomes fictícios: Bairro Santo Caju, Bar do Sêo Zé, Mercadinho Arretado, Pensão Dona Ciça, Praça do Cajueiro, Espetinho do Tonho, Caju FC x Siri EC | Humor local sem usar marcas ou lugares reais |
| 21 | 2026-12-11 | Fumo adiantado para o M1 com um kit inicial (10 cigarros, 12 porções de tabaco, 20 sedas, isqueiro); no M3 vira item comprado no mercadinho | Pedido do usuário; a regra fica em `shared/src/fumo.ts`, pronta para o inventário real |
| 22 | 2026-12-11 | Efeitos do fumo: correr 20% mais lento enquanto fuma e tosse aleatória (mais com enrolado torto). Sem bônus de "status" | Tom de comédia sem glamourizar; aviso de saúde sempre visível no painel |
| 23 | 2026-12-11 | Minijogo de enrolar: o material é gasto ao começar (só volta se desistir antes de mexer no tabaco) | Cria risco e graça (rasgar a seda dói) |
| 24 | 2026-12-11 | Personagem para o Tripo3D: peças separadas (cabeça, tronco, braço, perna, cabelos), com a pele em cinza claro pintada pelo código | Encaixa direto no ragdoll de 6 partes e permite customizar tom de pele, cabelo e roupa |
| 25 | 2026-12-11 | Modelos 3D dos props feitos em código (`client/src/world/modelos.ts`) em vez de IA paga; marca da cerveja fictícia "Siri Lager" | Tripo não exporta sem plano; modelos em código são leves, instanciáveis e sem marca real |
| 26 | 2026-12-11 | Aparência ganhou roupa (camiseta, regata, listrada, camisa de time fictícia com número), bermuda, chinelo, pança, bigode, barba e cavanhaque; o tipo foi para `shared/` com validação | Bonecos variados sem depender de modelo externo; o M2 precisa sincronizar e validar a aparência que vem da rede |
| 27 | 2026-12-11 | Colyseus 0.18 (em vez do 0.16 do plano) usando só `@colyseus/core` + `ws-transport` + `schema` | Versão atual; o pacote `colyseus` completo puxa Redis, auth e monitor, que não usamos |
| 28 | 2026-12-11 | Sala por link: `?sala=codigo` com `filterBy(['sala'])`; sem código, o jogo inventa um ("caju-siri-42") e põe na URL | Jeito mais curto de chamar a turma: copiar e colar o link |
| 29 | 2026-12-11 | Corpo do jogador com autoridade do cliente; o servidor só valida (teleporte, faixas, alcance do empurrão). Ragdoll vai como 6 transforms (42 números) a 20 Hz só enquanto está caído | Jogo cooperativo e casual: sem atraso de input, e o tráfego fica pequeno |
| 30 | 2026-12-11 | Props por posse: quem acorda o prop pede a posse, simula e transmite a 15 Hz; os outros deixam o prop cinemático seguindo a pose. A cópia remota do jogador não empurra props (só colide com jogadores) | Evita duas físicas brigando pelo mesmo objeto |
| 31 | 2026-12-11 | Sem servidor, o jogo segue sozinho (offline) | `npm run dev:client` continua útil e uma queda de conexão não trava ninguém |
| 32 | 2026-12-11 | Sentar e deitar são no chão por enquanto; sentar na cadeira fica para o M3/M4 junto com as interações do bar | Precisa de sistema de "encaixe" em móveis |
| 33 | 2026-12-12 | O cigarro fica num suporte próprio, que vai da mão para o canto da boca no trago | Preso só na mão, ele afundava dentro da cabeça grande do boneco e sumia |
| 34 | 2026-12-12 | Seda e tubinho visíveis nas mãos durante o minijogo de enrolar; pose e seda vão pela rede | Antes só aparecia o cartão do minijogo, e os amigos não viam nada |
| 35 | 2026-12-12 | Balcão de compra no mercadinho já agora (só fumo), com B$ de mentirinha e carteira só na memória | Sem loja, quem acabava o cigarro ficava travado; o resto da economia (salvar, ganhar dinheiro, bebidas) é o M3 |
