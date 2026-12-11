# Boteco do Bairro 🍺

Jogo 3D cooperativo, caótico e fofo, que se passa no **Bairro Santo Caju**, um bairro fictício de uma cidadezinha sergipana.
Roda no navegador: Three.js + Rapier (física) + TypeScript + Vite.

> **Status: Marco 1 (M1).** Um jogador explorando o bairro com física e ragdoll. O multiplayer entra no M2. O roteiro completo está em [PLANO.md](PLANO.md).

## Rodar

Requer Node 20+.

```bash
npm install
npm run dev        # abre em http://localhost:5173
```

Outros comandos:

```bash
npm test           # testes (Vitest)
npm run typecheck  # checagem de tipos
npm run build      # build de produção em client/dist
npm run preview    # serve o build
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
| **C** | D-pad ↑ | acender / jogar fora o cigarro |
| **R** | D-pad ↓ | enrolar tabaco na seda (minijogo) |
| **mouse** · **roda** | analógico direito | girar a câmera · zoom |
| **H** | | mostrar/esconder a ajuda |
| **F3** | | contador de FPS |
| **Esc** | | soltar o mouse |

Clique na tela para entrar (o mouse fica preso para controlar a câmera).

## O que tem no M1

- Bairro noturno: avenida + rua transversal, calçadas de pedra portuguesa em ondas, postes com luz âmbar e fios bagunçados, muros pichados, faixa de pedestre e obra da prefeitura "com entrega prevista para 2019"
- **Bar do Sêo Zé**: toldo listrado, varal de lâmpadas, mesas e cadeiras de plástico amarelas, balcão, banquinhos, prateleira de garrafas, geladeira, sinuca, TV, jukebox e banheiro
- **Mercadinho Arretado** (dá para entrar), **Pensão Dona Ciça**, **Base da Guarda Municipal**, 9 casas com murinho, **Praça do Cajueiro** com coreto, bancos, cajueiros e **churrasquinho** soltando fumaça, ponto de ônibus
- Boneco chibi procedural com aparência aleatória (pele, cabelo, roupa, tênis, boné/chapéu de palha, óculos)
- Física: andar com balanço, pular, **tropeçar correndo em objetos leves**, **cair de altura vira ragdoll**, se jogar no chão, levantar com transição suave, empurrar objetos
- Objetos físicos: garrafas (quebram em cacos), cones, cadeiras, mesas, caixas de cerveja, lixeiras e uma **viatura virada**
- **Fumo**: todo mundo nasce com um kit (maço, tabaco, seda e isqueiro). Acender, tragar, soltar a baforada e tossir, com fumaça subindo da ponta. **Minijogo de enrolar** em 3 etapas: espalhar o tabaco sem rasgar a seda, enrolar alternando os lados e fechar na hora certa. O enrolado sai **perfeito**, **ok** ou **torto**: o perfeito dura mais, e o torto faz tossir mais. Fumando, o fôlego para correr cai. O aviso de saúde fica no painel
- Pós-processamento: bloom, vinheta e granulado leve

## Estrutura

```
shared/   regras puras e layout do bairro (testáveis, reaproveitados pelo servidor no M2)
client/   jogo no navegador
  src/core       loop, input (teclado/mouse/gamepad)
  src/render     renderer, pós-processamento, céu, texturas procedurais, merge de malhas
  src/physics    mundo Rapier
  src/world      construção do bairro e props físicos
  src/entities   boneco, pose procedural, ragdoll, jogador
  src/gameplay   câmera em 3ª pessoa
  src/ui         HUD
  public/assets  modelos .glb, áudio e vídeos da TV (trocáveis, ver ASSETS.md)
```

## Trocar placeholders por modelos 3D

Prompts prontos para o Tripo3D em [TRIPO3D.md](TRIPO3D.md). Veja [ASSETS.md](ASSETS.md): gere o `.glb`, coloque em `client/public/assets/models/` e adicione o id em `manifest.json`.
