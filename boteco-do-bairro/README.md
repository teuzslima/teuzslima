# Boteco do Bairro 🍺

Jogo 3D cooperativo, caótico e fofo, que se passa no **Bairro Santo Caju**, um bairro fictício de uma cidadezinha sergipana.
Roda no navegador: Three.js + Rapier (física) + TypeScript + Vite.

> **Status: Marco 2 (M2).** Multiplayer de até 8 pessoas por sala, com chat, empurrões, ragdoll e objetos sincronizados. O roteiro completo está em [PLANO.md](PLANO.md).

## Rodar

Requer Node 20+.

```bash
npm install
npm run dev
```

`npm run dev` sobe **duas coisas juntas**: o servidor de salas (porta 2567) e o jogo (http://localhost:5173).
Ao abrir, a URL ganha um código de sala, por exemplo `?sala=caju-siri-42`. **Mande esse link para a turma**: quem abrir cai na mesma sala (até 8 pessoas). Também tem o botão "copiar convite" no canto de cima.

Jogar com amigos na mesma rede (Wi-Fi de casa): use o endereço "Network" que o Vite mostra no terminal (ex.: `http://192.168.0.10:5173/?sala=...`). O jogo procura o servidor na mesma máquina, porta 2567. Se o Windows perguntar, libere o Node no firewall.

Sem o servidor rodando, o jogo continua funcionando sozinho (aparece "servidor offline").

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
| **G** | Back / Select | comprar no balcão do mercadinho |
| **mouse** · **roda** | analógico direito | girar a câmera · zoom |
| **H** | | mostrar/esconder a ajuda |
| **F3** | | contador de FPS |
| **Esc** | | soltar o mouse |

Na tela de entrada, escolha o apelido e clique em **Entrar no bairro** (o mouse fica preso para controlar a câmera). O apelido e o visual do boneco ficam salvos no navegador.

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
- **Mercadinho Arretado** (dá para entrar), **Pensão Dona Ciça**, **Base da Guarda Municipal**, 9 casas com murinho, **Praça do Cajueiro** com coreto, bancos, cajueiros e **churrasquinho** soltando fumaça, ponto de ônibus
- Boneco chibi procedural com aparência aleatória (pele, cabelo, roupa, tênis, boné/chapéu de palha, óculos)
- Física: andar com balanço, pular, **tropeçar correndo em objetos leves**, **cair de altura vira ragdoll**, se jogar no chão, levantar com transição suave, empurrar objetos
- Objetos físicos: garrafas (quebram em cacos), cones, cadeiras, mesas, caixas de cerveja, lixeiras e uma **viatura virada**
- **Fumo**: todo mundo nasce com um kit (maço, tabaco, seda e isqueiro). Acender, tragar, soltar a baforada e tossir, com fumaça subindo da ponta. **Minijogo de enrolar** em 3 etapas: espalhar o tabaco sem rasgar a seda, enrolar alternando os lados e fechar na hora certa. O enrolado sai **perfeito**, **ok** ou **torto**: o perfeito dura mais, e o torto faz tossir mais. Fumando, o fôlego para correr cai. O aviso de saúde fica no painel
- **Balcão do mercadinho**: chegue perto da caixa registradora do Mercadinho Arretado e aperte **G** para comprar maço, tabaco, seda e isqueiro com **B$**, um dinheiro de mentirinha (sem compra real nem saque). Todo mundo começa com B$ 60. O aviso de saúde aparece na loja. A carteira ainda não é salva: no M3 ela passa a ser guardada no servidor, e chegam jeitos de ganhar dinheiro.
- Pós-processamento: bloom, vinheta e granulado leve

## Estrutura

```
shared/   regras puras, layout do bairro, aparência e protocolo de rede (usados pelo cliente e pelo servidor)
server/   servidor de salas Colyseus (BairroRoom) + testes com clientes reais
client/   jogo no navegador
  src/net        conexão com a sala
  src/core       loop, input (teclado/mouse/gamepad)
  src/render     renderer, pós-processamento, céu, texturas procedurais, merge de malhas
  src/physics    mundo Rapier
  src/world      construção do bairro e props físicos
  src/entities   boneco, pose procedural, ragdoll, jogador local e jogadores remotos
  src/gameplay   câmera em 3ª pessoa
  src/ui         HUD, chat, nomes e balões
  public/assets  modelos .glb, áudio e vídeos da TV (trocáveis, ver ASSETS.md)
```

## Trocar placeholders por modelos 3D

Prompts prontos para o Tripo3D em [TRIPO3D.md](TRIPO3D.md). Veja [ASSETS.md](ASSETS.md): gere o `.glb`, coloque em `client/public/assets/models/` e adicione o id em `manifest.json`.
