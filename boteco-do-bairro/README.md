# Boteco do Bairro 🍺

Jogo 3D cooperativo, caótico e fofo, que se passa num bairro inspirado na **Farolândia**, em Aracaju (SE): o farol de ferro no meio da praça colorida, prédios altos de apartamento em volta e o **Xê Music Bar** do outro lado da avenida. Os estabelecimentos e as placas são fictícios.
Roda no navegador: Three.js + Rapier (física) + TypeScript + Vite.

> **Status: Marco 3 (M3).** Multiplayer de até 8 pessoas por sala, agora com carteira salva no servidor, bar e mercadinho, bebida, comida e embriaguez (com direito a apagar na praça e ser carregado pelos amigos). O roteiro completo está em [PLANO.md](PLANO.md).
>
> Jogo **18+**, com tom de comédia leve. O dinheiro do jogo (**B$**) é de mentirinha: não existe compra com dinheiro de verdade nem saque.

## Rodar

Requer Node 20+.

```bash
npm install
npm run dev
```

`npm run dev` sobe **duas coisas juntas**: o servidor de salas (porta 2567) e o jogo (http://localhost:5173).
Ao abrir, a URL ganha um código de sala, por exemplo `?sala=caju-siri-42`. **Mande esse link para a turma**: quem abrir cai na mesma sala (até 8 pessoas). Também tem o botão "copiar convite" no canto de cima.

Jogar com amigos na mesma rede (Wi-Fi de casa): use o endereço "Network" que o Vite mostra no terminal (ex.: `http://192.168.0.10:5173/?sala=...`). O jogo procura o servidor na mesma máquina, porta 2567. Se o Windows perguntar, libere o Node no firewall.

Sem o servidor rodando, o jogo continua funcionando sozinho (aparece "servidor offline"). Nesse modo a carteira fica guardada só no navegador.

A carteira, a bolsa e o "estado do fígado" de cada pessoa ficam no servidor, em `server/dados/boteco.sqlite` (outro caminho: variável `BOTECO_DB`). Ninguém faz cadastro: o navegador guarda um código anônimo e o servidor só guarda o *hash* dele. Abrir uma segunda aba no mesmo navegador entra como **visita**, com uma carteira que não é salva.

Outros comandos:

```bash
npm test             # testes (Vitest): regras, protocolo e o servidor com clientes de verdade
npm run typecheck    # checagem de tipos (shared, client, server)
npm run build        # build de produção em client/dist
npm start            # servidor de salas; depois do build, ele também entrega o jogo em http://localhost:2567
npm run dev:client   # só o jogo
npm run dev:server   # só o servidor
```

## Controles

| Teclado / mouse | Gamepad | Ação |
|---|---|---|
| **WASD** / setas | analógico esquerdo | andar |
| **Shift** | RT | correr (cuidado com os cones…) |
| **Espaço** | A | pular · levantar depois de cair |
| **E** ou **clique** | X | empurrar (mesas, cadeiras, garrafas) |
| **F** | B | se jogar no chão (ragdoll) |
| **1** | LB | acenar |
| **2** | Y | dançar |
| **3** | RB | brindar (perto de alguém que também brinda: **tim-tim!**) |
| **4** · **5** | D-pad ← · → | sentar · deitar |
| **Enter** | | conversar (o texto aparece num balão em cima da cabeça) |
| **C** | D-pad ↑ | acender / jogar fora o cigarro |
| **R** | D-pad ↓ | enrolar tabaco na seda (minijogo) |
| **G** | Back / Select | balcões · sentar/levantar nas mesas de jogo · sinuca · jukebox · controle da TV · carregar amigo apagado nas costas · largar |
| **Q** | Start | trocar o que está na mão (bebida, comida, água) |
| **V** | R3 | beber/comer o que está na mão · com **água**, jogar na cara de quem apagou |
| **T** | L3 | trabalho: bater o ponto, tirar e entregar pedidos, acalmar confusão, acordar quem dormiu, conferir licença, vender no carrinho, chamar o garçom, pegar e passar encomenda, abordar |
| **mouse** · **roda** | analógico direito | girar a câmera · zoom |
| **H** | | mostrar/esconder a ajuda |
| **F3** | | contador de FPS |
| **Esc** | | soltar o mouse |

Na loja: **1–8** compram, **P** liga "pendurar na conta da mesa" (só no bar), **X** racha a conta entre quem está no bar, **V** devolve os cascos e **G/Esc** fecha.

Na **sinuca**, aperte **G** quando for sua vez para entrar na mira: o **mouse** (ou **A/D**, ou o analógico direito) gira o taco, **Shift** deixa a mira fina, **segure Espaço** (A no gamepad) para dar força e **solte** para bater. Com **bola na mão**, **W/A/S/D** mexem a branca antes da tacada. **G** sai da mira.

Nas **mesas de jogo** (truco, dominó, damas), chegue perto e aperte **G** para sentar. A câmera vai para o seu lugar e a sua mão aparece na tela, para jogar com o **mouse** ou com o teclado: **1–7** jogam a carta ou a pedra, **B** começa a partida, **T** pede truco (ou aumenta), **A** aceita ("desce!"), **X** corre, **C** joga coberta, **Q/E** escolhem a ponta do dominó e **P** passa. Nas damas é só clicar na peça e depois na casa. **G** levanta.

No **trabalho**, o **T** faz o que a dica na tela mostrar. No copo do garçom, **segure Espaço** (ou o mouse) e **solte** na linha rosa. No "acalmar" da guarda, aperte **W/A/S/D** na ordem que aparece. Nos painéis de ponto, carrinho e pedido, **1–4** escolhem.

Na **jukebox** e na **TV**, as teclas **1–0** escolhem a música ou o canal; votar e furar a fila é pelo mouse.

Comandos no chat: `/pix Nome 12,50` (manda B$ para alguém da sala), `/extrato` (últimas movimentações) e `/carteira`.

Na tela de entrada, escolha o apelido e clique em **Entrar no bairro** (o mouse fica preso para controlar a câmera). O apelido e o visual do boneco ficam salvos no navegador.

## A Farolândia

- **Farol** de ferro no meio da **Praça do Farol** (~25 m): pernas pretas abertas até o disco da plataforma, cone branco pichado, torre treliçada com tubo branco, galerias e a lanterna acesa, com **facho girando** à noite
- Chão da praça em pedra amarela, **anéis coloridos** pintados em volta da base, **pérgola vermelha**, bancos de concreto com assento amarelo rabiscado, canteiros com meio-fio branco, cajueiros e o churrasquinho
- **Xê Music Bar** em frente ao farol: paredão rosa com ripado preto em cima, portas pretas e logo redondo (fictício). Dentro tem palco com bateria, caixas de som e luzes azul e roxa, sinuca de borda laranja, mesas de madeira, pilar vermelho, cartazes de shows e o **balcão de paletes**, onde dá para comprar (G)
- **Prédios altos** de apartamento em volta do bairro, com janelas acesas
- **Bar do Sêo Zé com cara de boteco brasileiro**: azulejo português nas paredes, bandeira do Brasil e flâmulas de time (fictícios), bandeirinhas de São João no teto e no toldo, ventiladores de teto girando, cardápio no quadro de giz, estufa de salgados, filtro de barro, garrafa de caninha com ervas, caixas de cerveja empilhadas e as plaquinhas "FIADO SÓ AMANHÃ", "PAGOU, BEBEU" e "PROIBIDO falar de política e de time". Na calçada, um cavalete de giz anuncia o forró
- **Posto Pelox** (fictício) na esquina oeste: cobertura branca com faixa amarela e vermelha, duas ilhas de bombas, totem de preços, calibrador, um carro popular abastecendo e a **Conveniência Pelox 24h**. No caixa da conveniência dá para comprar água, refri, latinha, salgadinho, amendoim, cigarro e isqueiro (G). É proibido fumar perto das bombas

## Empregos (M5)

Bata o ponto com **T** e trabalhe em troca de B$ (dinheiro de mentirinha). Cada emprego tem **XP e nível**: a cada nível o pagamento sobe 5%, até +50%. O XP e a licença ficam salvos no seu perfil.

- **Garçom do Sêo Zé** (relógio de ponto no fundo do bar): camisa branca, gravata-borboleta e avental. Os fregueses da área externa só pedem quando tem garçom de serviço, e jogadores no bar também podem chamar o garçom (T), pagando na hora. Tire o pedido no balcão com o **minijogo do copo** e leve até a mesa. A gorjeta depende do colarinho e da pressa. Pedido de jogador que não chega a tempo volta para a carteira
- **Guarda do Bairro** (Base da Guarda, fictícia): colete azul com faixas e "GUARDA DO BAIRRO" escrito, sem brasão nem insígnia, com rádio no peito e **lanterna** que acende à noite. Os chamados chegam pelo **rádio**: **confusão** entre moradores ("Foi pênalti SIM!"), que se resolve no papo com o minijogo de **acalmar**; **morador cochilando** no banco da praça; e **jogador que apagou**, que a guarda acorda. A guarda também **confere a licença** dos ambulantes. É comédia, sem violência
- **Vendedor ambulante** (depósito de carrinhos na entrada da praça): sai empurrando um carrinho de **milho, pipoca e picolé**. Moradores vêm comprar e falam o que querem no balão, e é preciso entregar o produto certo. Jogadores compram com T perto do carrinho, e o vendedor fica com 60% do preço. A **licença** (B$ 15, vale 2 horas, tirada na Base da Guarda) aumenta o movimento e a margem. Sem licença, a guarda dá **advertência**; na segunda, o carrinho vai para o depósito por 3 minutos e sai uma multa de B$ 10
- **Aviãozinho** (bico por fora, no orelhão do beco ao lado do Mercadinho): anda **à paisana**, sem farda, e para os outros jogadores aparece como se estivesse de folga. No orelhão pega 3 "encomendas" 📦 (o conteúdo nunca é dito) e leva cada uma ao morador que está esperando, marcado com 📦. Paga B$ 6 por entrega, mais que os outros empregos. O risco: cada entrega tem 50% de chance de virar **denúncia anônima** no rádio da Guarda (🚨 no lugar). A Guarda pode **abordar** qualquer pessoa (T perto dela). Quem está limpo segue a vida; o aviãozinho pego com encomenda no bolso perde tudo, paga multa de B$ 20 e passa **90 s no xadrez**, a gaiolinha na frente da Base. Sair do jogo não tira ninguém do xadrez. A guarda ganha B$ 8 pelo flagrante. Nada de violência: a abordagem é conversa e o xadrez é cômico
- **Um precisa do outro**: os fregueses só pedem com garçom de serviço, os chamados só aparecem com guarda na rua, a guarda acorda quem apagou, a licença do ambulante sai na base da guarda e todo mundo compra milho do ambulante
- **Moradores** (NPCs): 10 passantes andando pelas calçadas e pela praça e 4 fregueses nas mesas de fora do bar, todos com nome e balão de fala. O servidor simula e todo mundo vê igual
- Sem servidor, os três empregos funcionam do mesmo jeito (com os moradores)

## Jogos de mesa (truco, dominó e damas)

- **Truco paulista** na mesa de toalha xadrez da área externa do Bar do Sêo Zé. São 2 contra 2 com baralho de 40 cartas, vira e manilha (a carta seguinte à vira, com a força ♣ zap > ♥ copas > ♠ espadas > ♦ ouros). Tem pedido de **truco → seis → nove → doze**, que o outro time aceita, corre ou aumenta. Também tem **carta coberta** a partir da segunda vaza, **mão de onze** (o time com 11 vê a mão do parceiro e decide se joga, valendo 3) e **mão de ferro** (11 a 11). Ganha quem fizer 12 pontos
- **Dominó em duplas** na mesa de plástico amarela da praça. São 28 pedras, 7 para cada um, e não tem monte. A primeira mão sai com a carroça de 6. Quem bate marca os pontos que sobraram na mão dos adversários. Se trancar, ganha a dupla com menos pontos na mão. A partida vai até 50
- **Damas brasileiras** na mesa de concreto com tabuleiro pintado, na praça. Comer é obrigatório e vale a **lei da maioria** (tem que pegar a sequência que come mais peças). A pedra come para trás e a **dama voa**. Há empate depois de 20 lances seguidos só de dama, sem captura
- **Fregueses da casa** completam a mesa: quem está jogando sozinho chama os bots (Seu Bené, Dona Cotinha, Tião, Zefa…), que sentam nas cadeiras, ganham nome em cima da cabeça, gritam "TRUCO!" e "Passo!" em balão e fazem um gesto quando jogam. Quem levanta no meio do jogo é substituído por um freguês, e alguém que chega pode sentar no lugar de um freguês (se a mesa não estiver valendo dinheiro)
- **Mão secreta**: o servidor só manda para cada jogador as cartas ou pedras dele. Os outros veem apenas quantas cada um tem (e a carta coberta vai virada para todos)
- **Aposta em B$ (dinheiro de mentirinha)**: B$ 2, 5, 10 ou 20 por pessoa, escolhida por quem sentou primeiro. Só vale quando tem **gente nos dois times**. Contra os fregueses a partida é de graça, para ninguém "farmar" bot. Quem ganhou divide o pote e, se der empate nas damas, cada um recebe a sua aposta de volta
- A mesa mostra o jogo no próprio tampo para quem passa: as cartas da vaza, a vira, o monte, a cobrinha de dominó e o tabuleiro das damas. O placar aparece no topo da tela quando você está perto
- Sem servidor, as três mesas funcionam do mesmo jeito contra os fregueses

## O que tem no M4 (sinuca, TV e jukebox)

- **Sinuca de verdade** nas duas mesas (Bar do Sêo Zé e Xê). A física é 2D e **roda no servidor**: tabelas, caçapas, choque entre bolas e atrito do pano. A trajetória chega pronta, e todo mundo vê a mesma tacada, com som de taco, bola, tabela e caçapa
- **Bola 8 simplificada**: quem encaçapa primeiro fica com as lisas ou com as listradas. Para ganhar, limpe o seu grupo e mate a 8. É falta derrubar a branca, não tocar em nada ou bater primeiro na bola do outro, e quem sofre a falta joga com **bola na mão**. Derrubar a 8 antes da hora perde a partida
- **Desafio com aposta opcional**: amistoso, B$ 5, 10, 20 ou 50, só com o dinheiro de mentirinha do jogo. Na hora de aceitar, os dois pagam a aposta, e quem ganha leva o pote. Quem desiste ou sai da sala entrega a partida. Sem servidor, dá para **treinar sozinho** com a mesma física
- Mira com linha tracejada, bola fantasma e a direção que a bola acertada vai tomar. O placar fica no topo da tela para quem está perto da mesa
- **TV do bar com 4 canais** (Canal 7 Esporte, TV Farol, Farol Music e Jornal da Farolândia). A grade vem de `shared/src/canais.json`. O servidor guarda só o canal, e cada cliente calcula o trecho pelo relógio do servidor, então todo mundo vê a mesma cena
  - **Futebol ao vivo** com times e placar fictícios, gerados pela semente do jogo: os gols saem na mesma hora para todos, com vinheta de "GOOOL" e barulho de torcida
  - Novela "Amor de Caju", clipes, jornal com letreiro correndo, comerciais de marcas inventadas e previsão do tempo
  - Uma mídia pode ter `url` com um vídeo seu (ex.: `/assets/tv/meu-video.mp4`). O vídeo se ajusta ao relógio quando sai mais de 0,5 s do lugar
- **Jukebox do Sêo Zé** com 10 músicas e artistas inventados (forró, xote, brega, arrocha, axé, samba e piseiro), tocadas por **síntese no navegador**, sem arquivo de áudio. O som sai da jukebox: abaixa com a distância e muda de lado conforme a câmera
  - Pedir uma música custa B$ 1. A mais votada toca primeiro, e **furar a fila** custa B$ 5. Cada pessoa tem no máximo 2 pedidos na fila
  - Com a fila vazia, toca a "rádio do bar", que todo mundo ouve no mesmo ponto

## O que tem no M3 (noite de bar)

- **Carteira salva no servidor** (SQLite), em centavos de B$, com extrato de cada movimentação. Todo mundo começa com B$ 100 e ganha **B$ 30 de mesada** no primeiro login do dia. Devolver cascos de cerveja no balcão dá B$ 0,50 cada
- **Balcões**: o **Xê Music Bar** (latinha, cerveja, caninha, refri, água e amendoim), o **Mercadinho Arretado** (água, refri, latinha, salgadinho e fumo) e o **Bar do Sêo Zé** (cerveja, caninha, refri, água, espetinho, caldinho e amendoim). Os avisos de saúde ficam no rodapé da loja
- **Hora do jogo**: das 21h às 23h do relógio do bairro passa a Taça do Bairro na TV do bar, e o Sêo Zé sobe a cerveja e o espetinho em 30%
- **Conta da mesa**: no bar dá para pendurar (P) e depois **rachar a conta** (X) entre todo mundo que está no bar. Quem não tem dinheiro paga o que dá, e o resto fica pendurado
- **Pix** entre a turma pelo chat (`/pix Nome valor`)
- **Item na mão** (Q) e **beber/comer** (V), com animação de gole e garrafa, lata, copo, espetinho ou caldinho na mão, visíveis para todos
- **Embriaguez** contada pelo servidor: o álcool vai do estômago para o sangue aos poucos, e comer segura a subida. Fases: sóbrio, alegrinho, tonto, bêbado e trebado. Os efeitos aumentam com a fase:
  - a visão fica dupla e ondulada e a câmera balança
  - o controle puxa para os lados, o boneco tropeça nos próprios pés e anda torto
  - aparecem soluços
  - o chat sai **enrolado** ("eu tô de booa, *hic* sério")
- **Passar mal e apagar**: trebado, o boneco pode vomitar (uma poça que some sozinha). Passando do limite, ele **apaga** por até 45 s, com a tela escura e roncando
- **Ajudar o amigo**: chegue perto de quem apagou e aperte **G** para levar a pessoa **nas costas** (quem carrega anda mais devagar e não corre). Com **água** na mão, **V** joga água na cara e acorda a pessoa
- **Ressaca**: quem acorda fica com a luz incomodando e corre mais devagar até passar. Água e comida ajudam
- Medidor de embriaguez com dica ("Bora de água e um caldinho?") e avisos de moderação. Sem glamourizar: o jogo sempre empurra para parar, comer e beber água

## O que tem no M2 (multiplayer)

- Servidor **Colyseus** com salas por link (`?sala=codigo`), até 8 jogadores por sala
- Todo mundo se vê andando, correndo, pulando, fumando e fazendo emotes, com **interpolação** suave (~110 ms de atraso)
- **Ragdoll replicado**: quando alguém cai, os outros veem o corpo mole caindo do mesmo jeito
- **Empurrar outros jogadores** (E): o empurrado vira ragdoll. Dá para trombar nos outros andando
- **Objetos sincronizados por posse**: quem chuta a cadeira simula a física e transmite. Os outros veem a mesma cadeira voando. Garrafa quebrada quebra para todo mundo. Quem entra depois vê tudo onde ficou
- **Chat** (Enter) com balão em cima da cabeça e histórico no canto
- Emotes novos: **brindar** (com garrafa na mão e **tim-tim** sincronizado quando dois brindam juntos), **sentar** e **deitar**
- Nome em cima de cada boneco, painel da sala com contador e botão de convite, relógio do bairro igual para todos
- O servidor valida tudo que chega (nomes, chat, posições, teleporte, alcance do empurrão, posse dos objetos)

## O que tem no M1

- Bairro noturno: avenida + rua transversal, calçadas de pedra portuguesa em ondas, postes com luz âmbar e fios bagunçados, muros pichados, faixa de pedestre e obra da prefeitura "com entrega prevista para 2019"
- **Bar do Sêo Zé**: toldo listrado, varal de lâmpadas, mesas e cadeiras de plástico amarelas, balcão, banquinhos, prateleira de garrafas, geladeira, sinuca, TV, jukebox e banheiro
- **Mercadinho Arretado** (dá para entrar), **Pensão Dona Ciça**, **Base da Guarda Municipal**, 9 casas com murinho, praça com bancos, cajueiros e **churrasquinho** soltando fumaça (no M3 virou a **Praça do Farol**), ponto de ônibus
- Boneco chibi procedural com aparência aleatória (pele, cabelo, roupa, tênis, boné/chapéu de palha, óculos)
- Física: andar com balanço, pular, **tropeçar correndo em objetos leves**, **cair de altura vira ragdoll**, se jogar no chão, levantar com transição suave, empurrar objetos
- Objetos físicos: garrafas (quebram em cacos), cones, cadeiras, mesas, caixas de cerveja, lixeiras e uma **viatura virada**
- **Fumo**: todo mundo nasce com um kit (maço, tabaco, seda e isqueiro). Acender, tragar, soltar a baforada e tossir, com fumaça subindo da ponta. **Minijogo de enrolar** em 3 etapas: espalhar o tabaco sem rasgar a seda, enrolar alternando os lados e fechar na hora certa. O enrolado sai **perfeito**, **ok** ou **torto**: o perfeito dura mais, e o torto faz tossir mais. Fumando, o fôlego para correr cai. O aviso de saúde fica no painel
- **Balcão do mercadinho**: chegue perto da caixa registradora do Mercadinho Arretado e aperte **G** para comprar com **B$**, um dinheiro de mentirinha (sem compra real nem saque). No M3 a loja ganhou bebidas e comida, e a carteira passou a ser salva no servidor.
- Pós-processamento: bloom, vinheta e granulado leve

## Estrutura

```
shared/   regras puras, layout do bairro, aparência e protocolo de rede (usados pelo cliente e pelo servidor)
server/   servidor de salas Colyseus (BairroRoom), persistência (SQLite, com JSON de reserva) + testes com clientes reais
client/   jogo no navegador
  src/net        conexão com a sala
  src/core       loop, input (teclado/mouse/gamepad)
  src/render     renderer, pós-processamento, céu, texturas procedurais, merge de malhas
  src/physics    mundo Rapier
  src/world      construção do bairro e props físicos
  src/entities   boneco, pose procedural, ragdoll, jogador local e jogadores remotos
  src/gameplay   câmera em 3ª pessoa, fumo, minijogo de enrolar e economia (local/servidor)
  src/ui         HUD, chat, nomes e balões
  public/assets  modelos .glb, áudio e vídeos da TV (trocáveis, ver ASSETS.md)
```

## Trocar placeholders por modelos 3D

Prompts prontos para o Tripo3D em [TRIPO3D.md](TRIPO3D.md). Veja [ASSETS.md](ASSETS.md): gere o `.glb`, coloque em `client/public/assets/models/` e adicione o id em `manifest.json`.
