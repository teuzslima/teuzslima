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
| 36 | 2026-12-12 | Banco: `node:sqlite` (nativo do Node 22+), atrás de uma interface `Repo`; sem ele, cai para um arquivo JSON. Postgres fica para quando precisar | Nada de dependência nativa para compilar no Windows; trocar de banco é trocar o `Repo` |
| 37 | 2026-12-12 | Dinheiro sempre em centavos inteiros (`B$ 12,50` = 1250), com extrato de cada movimentação | Sem erro de arredondamento; dá para auditar |
| 38 | 2026-12-12 | Identidade = token anônimo do navegador; o banco guarda só o sha256. A mesma pessoa em duas abas entra como visita (carteira não salva) | Uma carteira não pode estar em dois lugares ao mesmo tempo, e testar com várias abas continua fácil |
| 39 | 2026-12-12 | Servidor manda na carteira, na bolsa e na embriaguez; o cliente faz o gesto na hora (gole, acender) e corrige com o perfil que volta | Sem atraso visível e sem dinheiro "inventado" pelo cliente |
| 40 | 2026-12-12 | Começa com B$ 100; mesada de B$ 30 no primeiro login do dia; casco devolvido vale B$ 0,50. Empregos (o jeito "de verdade" de ganhar) são do M5 | Dá para fazer uma noite inteira de bar no primeiro dia sem depender de trabalho |
| 41 | 2026-12-12 | Hora do jogo da Taça do Bairro (21h–23h do relógio): cerveja e espetinho +30%, arredondado a 50 centavos | "Preço dinâmico em dia de jogo" do plano, simples e previsível |
| 42 | 2026-12-12 | Embriaguez em dois estágios (estômago → sangue). Comida freia a absorção; água baixa o teor e a ressaca. O vômito põe metade do estômago para fora; apaga com teor 1,0, por 45 s; acorda com teor ≤ 0,45 e ressaca cheia | Quem bebe rápido demais passa mal antes de apagar, e quem continua bebendo apaga mesmo. A curva dá uma noite de ~8 a 9 doses até apagar |
| 43 | 2026-12-12 | Fala enrolada aplicada pelo servidor, a partir do teor que ele mesmo conta | O cliente não consegue "disfarçar" a bebedeira |
| 44 | 2026-12-12 | Carregar nas costas: o servidor só registra quem carrega quem; cada cliente desenha o carregado deitado nos ombros de quem carrega | Nada de física de corpo preso (instável); fica leve e sincronizado |
| 45 | 2026-12-12 | G é contextual: amigo apagado do lado > balcão > aviso | Uma tecla só para "interagir", sem decorar mais botões |
| 46 | 2026-12-12 | Posição "teleportada" (respawn) é aceita depois de 0,5 s coerente no lugar novo | Antes, quem voltava ao spawn ficava com a posição congelada no servidor para sempre |
| 47 | 2026-12-12 | Efeitos de bêbado sem nada gráfico: visão dupla, câmera balançando, andar torto, soluço, poça cômica que some, tela escura com "Zzz". Medidor sempre sugere parar, comer e beber água | Classificação 18+ com comédia leve, sem glorificar excesso |
| 48 | 2026-12-12 | O bairro passa a se chamar **Farolândia** e o layout segue a de Aracaju: o farol no meio da praça e a casa de show em frente | Pedido do usuário. O nome do bairro é geográfico; os estabelecimentos continuam fictícios |
| 49 | 2026-12-12 | A casa de show real virou **Xê Music Bar**, com logo próprio (estrela e letras), sem retrato de pessoa real nem marcas | Pedido do usuário (só trocar o nome) e a regra de placas fictícias |
| 50 | 2026-12-12 | Coreto saiu; a praça ganhou farol, anéis coloridos, pérgola vermelha e bancos de concreto amarelos, como nas fotos | Fidelidade ao lugar sem copiar placas |
| 51 | 2026-12-12 | Farol e prédios altos feitos em código; o facho são dois cones aditivos girando, sem luz real | Lê bem de longe e custa quase nada no desempenho |
| 52 | 2026-12-12 | "Barzinho" do pedido = Bar do Sêo Zé (o boteco). A decoração brasileira é só visual: azulejo, bandeirinhas, flâmulas, quadro de giz, filtro de barro, ventilador | O Xê já tem identidade própria de casa de show; o boteco é o bar "de raiz" |
| 53 | 2026-12-12 | O posto real virou **Posto Pelox**, com logo e cores próprios (sem marca real). Preços do totem são decorativos | Pedido do usuário e a regra de placas fictícias |
| 54 | 2026-12-12 | O posto ocupa o lugar de duas casas (casa_06 e casa_07); o teste agora pede de 6 a 12 casas | O posto precisa de uma esquina de verdade |
| 55 | 2026-12-12 | A conveniência vende de tudo menos combustível; o carro e as bombas são cenário | Dirigir não está no escopo; o posto é ponto de encontro e loja |
| 56 | 2026-12-13 | Sinuca com física 2D própria (passo fixo de 1/240 s, só +, ×, ÷ e √), simulada no servidor. A trajetória vai em quadros de 20 Hz, em milímetros inteiros (~10 KB por tacada) | Todo mundo vê a mesma tacada; o cliente só anima. Rapier seria pesado e não determinístico entre máquinas |
| 57 | 2026-12-13 | Bola 8 simplificada: sem "cantar" caçapa e sem regra de tabela; a 8 na abertura volta para o pé | Regras que a turma entende sem manual |
| 58 | 2026-12-13 | Aposta só com B$ (dinheiro do jogo): 0, 5, 10, 20 ou 50. O dinheiro sai das duas carteiras ao aceitar, e o pote vai para quem ganha. Desistir ou sair da sala entrega a partida | Ninguém foge com o pote, e não existe valor real envolvido |
| 59 | 2026-12-13 | Vez esquecida por 2 min passa para o outro com bola na mão; desafio sem resposta some em 2 min | A mesa não fica presa por quem foi ao banheiro |
| 60 | 2026-12-13 | Força da tacada pelo tempo real segurando o botão (1,3 s até o máximo), não pelo número de quadros | Justo em PC lento |
| 61 | 2026-12-13 | TV: a grade de cada canal roda "desde sempre" sobre o relógio do servidor; o servidor guarda só o canal. O cliente acerta o relógio com um ping (`hora`), usando a medida de menor ida-e-volta | Sincronia sem tráfego contínuo, e quem entra depois cai no mesmo trecho |
| 62 | 2026-12-13 | Programas da TV desenhados em canvas (sem vídeos de terceiros). A mídia aceita `url` para um vídeo próprio | Sem conteúdo com direito autoral no repositório |
| 63 | 2026-12-13 | Jukebox por síntese (Web Audio) com músicas compostas pela semente; o som é espacial (PannerNode na jukebox) | Sem arquivos de música e sem direito autoral; a mesma música é igual para todos |
| 64 | 2026-12-13 | Jukebox: pedir B$ 1, furar B$ 5, máx. 2 pedidos por pessoa e 10 na fila; voto liga e desliga e não vale no próprio pedido. O primeiro pedido tira a rádio na hora | Ninguém monopoliza a jukebox, e pedir tem efeito imediato |
| 65 | 2026-12-13 | O controle da TV funciona de qualquer lugar dentro do bar; a jukebox, só perto dela | Mexer na TV é coisa de bar cheio; a jukebox tem tela |
| 66 | 2026-12-13 | Na mira da sinuca, o próprio boneco some para quem mira (os outros continuam vendo) | A câmera baixa atrás da branca ficava atrás da cabeça |
| 67 | 2026-12-13 | Compras no Xê e na conveniência Pelox estavam sendo recusadas pelo servidor (ele só aceitava bar e mercadinho). Agora aceita qualquer loja de `LOJAS` | Bug do M3 achado no M4 |
| 68 | 2026-12-13 | Jogos de mesa (pedido com imagens de exemplo): **truco paulista**, **dominó em duplas** e **damas brasileiras**, implementados do zero com arte própria do jogo. Nada do app de exemplo (personagens, telas ou visual) foi copiado | São jogos tradicionais, de domínio público; o resto é do estilo do Boteco |
| 69 | 2026-12-13 | Os três jogos têm a mesma interface (`Motor`: novo, vez, validas, aplicar, visao, bot, vencedor) em `shared/src/jogos`. O servidor e o modo offline usam o mesmo código | Um gerenciador de mesa só, e as regras são testadas uma vez |
| 70 | 2026-12-13 | A mão de cada jogador nunca vai no estado da sala: o estado leva só a visão pública (JSON), e cada humano sentado recebe a sua visão por mensagem (`mesa_visao`) | Ninguém espia a mão dos outros pelo DevTools |
| 71 | 2026-12-13 | Lugar vazio na hora de começar vira freguês da casa (bot). Os bots jogam a cada 0,75–1,4 s. O humano que demora 40 s tem a vez jogada pelo bot; quem levanta no meio do jogo é trocado por um freguês | A mesa sempre anda, mesmo com pouca gente na sala |
| 72 | 2026-12-13 | Aposta só com B$ e só quando tem humano nos dois times; quem levantou no meio perde a aposta; empate devolve; se ninguém do time vencedor continua sentado, o pote fica com a casa | Bot não vira fonte de dinheiro, e ninguém foge com o pote |
| 73 | 2026-12-13 | Truco paulista: manilhas pela vira (♦ < ♠ < ♥ < ♣), escada 1→3→6→9→12, o mesmo time não aumenta duas vezes seguidas, coberta só da 2ª vaza em diante, mão de onze vale 3 e não tem truco, mão de ferro vale 1. Empate de vaza: a próxima decide; empatou a 1ª e a 2ª, decide a 3ª; tudo empatado, ninguém marca | A variante mais jogada em bar, com o desempate mais comum |
| 74 | 2026-12-13 | Dominó sem monte (4 × 7 pedras); a carroça de 6 sai na 1ª mão, depois começa quem bateu; trancou empatado, dá as pedras de novo; partida até 50 | O jeito de praça, rápido, sem compra |
| 75 | 2026-12-13 | Damas: casa = linha × 8 + coluna, brancas embaixo e começando. A peça comida fica no tabuleiro até o fim do lance (não dá para pular duas vezes); vira dama só quem termina o lance na última linha; o bot é minimax de 3 lances | Regras oficiais brasileiras, sem casos ambíguos |
| 76 | 2026-12-13 | Sentado na mesa, o jogador fica sem colisão, na pose de sentar, e a câmera fica alta, por cima do ombro, olhando o tampo. Mão e botões ficam em HTML na tela; o clique não trava o mouse | Os bonecos chibi têm cabeça grande: a câmera na altura dos olhos ficava atrás das cabeças dos vizinhos |
| 77 | 2026-12-13 | A mesa de plástico que ficava em x = 19,5 na área externa virou a mesa do truco | Lugar de truco é na calçada do boteco |
| 78 | 2026-12-13 | A mesa de sinuca ganhou tabelas, moldura, as 6 caçapas (boca preta, aro de couro e cesto) e os diamantes, desenhados em `MesaSinuca3D` nas posições de `CACAPAS`; a bola que cai escorrega até a boca e afunda | O modelo era só três caixas: a física tinha caçapa, mas não dava para ver onde (pedido do usuário) |
