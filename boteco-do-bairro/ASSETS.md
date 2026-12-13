# ASSETS: modelos para trocar os placeholders

> Vai gerar no Tripo3D? Veja os prompts prontos em [TRIPO3D.md](TRIPO3D.md).

Todo objeto do jogo nasce como um **placeholder procedural** (caixas, cilindros e cápsulas coloridas).
Para trocar por um modelo de verdade:

1. Gere o modelo (com IA ou à mão) e exporte em **glTF binário (`.glb`)**.
2. Salve em `client/public/assets/models/<id>.glb`.
3. Adicione o `<id>` na lista de `client/public/assets/models/manifest.json`, por exemplo `["cone", "garrafa"]`.
4. Recarregue a página. Se o arquivo falhar, o placeholder continua no lugar (aparece um aviso no console).

**A física não muda.** Os colisores estão no código, então o modelo só precisa caber nas medidas abaixo.

## Regras gerais

- **Unidade:** 1 = 1 metro. **Eixo Y para cima**. A **frente** do objeto aponta para **+Z**.
- **Pivô (origem):** no **centro da base** (onde o objeto encosta no chão), salvo indicação.
- **Estilo:** low-poly suave, cores saturadas, cantos arredondados, cara de "brinquedo de vinil".
- **Materiais:** PBR simples (cor base + rugosidade). Brilho próprio (letreiros, lâmpadas) vai em `emissive`.
- **Texturas:** até 1024² (objetos pequenos até 512²). Embutidas no `.glb`.
- **Orçamento de polígonos:** respeite a coluna "Tris". Objetos repetidos muitas vezes (garrafa, cone) precisam ser leves.
- **Modelos atuais:** os placeholders já são modelos procedurais detalhados em `client/src/world/modelos.ts` (cadeira monobloco com braço, mesa com logo, garrafa 600 ml âmbar, engradado, cone, lixeira, viatura). Um `.glb` só precisa ser melhor que eles.

## Objetos físicos (props)

São desenhados com instancing. Com `.glb`, cada cópia vira um objeto separado (ainda leve nas quantidades atuais).

| id | O que é | Medidas L×A×P (m) | Tris | Observações |
|---|---|---|---|---|
| `garrafa` | garrafa de cerveja 600 ml, vidro verde ou âmbar, rótulo | 0,08 × 0,25 × 0,08 | ≤ 300 | pivô na base; ~60 cópias |
| `cone` | cone de trânsito laranja com faixa refletiva | 0,40 × 0,64 × 0,40 | ≤ 300 | base quadrada |
| `cadeira_plastico` | cadeira de plástico amarela de bar | 0,58 × 0,82 × 0,50 (monobloco com braços) | ≤ 800 | encosto em −Z |
| `mesa_plastico` | mesa de plástico amarela, logo de cerveja fictícia | 0,74 × 0,75 × 0,74 | ≤ 800 | |
| `caixa_cerveja` | engradado plástico vermelho com garrafas | 0,42 × 0,32 × 0,31 | ≤ 1000 | empilhável |
| `lixeira` | lixeira verde de calçada com tampa | 0,56 × 0,85 × 0,56 | ≤ 600 | |
| `viatura` | viatura fictícia da Guarda Municipal (branca e azul, giroflex) | 1,80 × 1,80 × 4,20 | ≤ 6000 | **sem brasões ou insígnias reais**; frente em +Z |

## Cenário (estático)

| id | O que é | Medidas L×A×P (m) | Tris | Observações |
|---|---|---|---|---|
| `casa_01` … `casa_09` | casa térrea colorida com laje, platibanda e caixa d'água | ver `shared/src/layout.ts` (≈ 8 × 3,4 × 9) | ≤ 4000 | pivô no **centro da planta, no chão**; fachada (porta e janelas) é desenhada à parte |
| `pensao` | pensão de 2 andares | 13 × 6,6 × 12 | ≤ 6000 | mesmo pivô das casas |
| `base_gcm` | base da Guarda Municipal (fictícia) | 10 × 3,8 × 11 | ≤ 5000 | mesmo pivô das casas |
| `bar_balcao` | balcão de madeira com tampo e friso iluminado | 9,2 × 1,13 × 0,85 | ≤ 3000 | pivô no centro da base; frente (lado dos clientes) em +Z |
| `banquinho` | banquinho alto de bar, assento vermelho, haste cromada | 0,42 × 0,80 × 0,42 | ≤ 500 | |
| `sinuca_mesa` | mesa de sinuca (só a mesa) | 2,60 × 0,90 × 1,50 | ≤ 5000 | **sem bolas**: desde o M4 as bolas, o taco e a mira são objetos à parte. Pano a 0,85 m do chão, área de jogo 2,24 × 1,12 |
| `tv_bar` | TV de tubo ou tela plana de parede | 1,90 × 1,10 × 0,10 | ≤ 1500 | pivô no **centro**; precisa de uma malha chamada **`tela`** (plano voltado para +Z), onde os canais da TV são desenhados (canvas ou vídeo) |
| `jukebox` | jukebox retrô com luzes | 0,90 × 1,80 × 0,60 | ≤ 3000 | |
| `farol` | farol de ferro treliçado com cone branco, galerias e lanterna | Ø 8,4 × 25,5 | ≤ 15000 | pivô no centro, no chão; o facho é desenhado à parte |
| `bomba_combustivel` | bomba de combustível com dois bicos e visor | 0,9 × 1,9 × 0,55 | ≤ 1500 | pivô no centro, no chão; frente (visor) em +Z |
| `cavalete` | cavalete de giz em A ("HOJE TEM") | 0,8 × 1,2 × 0,6 | ≤ 500 | pivô no centro, no chão |
| `pergola` | pérgola de ferro vermelha | 3,9 × 2,8 × 3,1 | ≤ 1000 | pivô no centro, no chão |
| `banco_praca` | banco de praça de madeira e ferro | 1,80 × 0,95 × 0,50 | ≤ 1000 | encosto em −Z |
| `arvore_cajueiro` | cajueiro com cajus amarelos e vermelhos | Ø ~4 × 4,5 | ≤ 3000 | tronco com Ø ≈ 0,5 m na base |
| `barraca_churrasquinho` | barraca de espetinho com churrasqueira e lona listrada | 2,0 × 2,2 × 1,2 | ≤ 3000 | precisa de uma malha chamada **`brasa`** (o brilho dela pisca) |
| `ponto_onibus` | abrigo de ônibus com banco e placa | 3,2 × 2,9 × 1,4 | ≤ 2000 | vidro em +Z |

## Itens de fumo

| id | O que é | Medidas L×A×P (m) | Tris | Observações |
|---|---|---|---|---|
| `cigarro` | cigarro de maço (papel branco, filtro laranja) | 0,014 × 0,014 × 0,09 | ≤ 200 | deitado ao longo de **+Z**, filtro na origem; a brasa acesa é procedural. Já é plugável |
| `cigarro_enrolado` | cigarro enrolado na seda, meio torto | 0,018 × 0,018 × 0,08 | ≤ 200 | igual ao `cigarro` |
| `maco_cigarro` | maço genérico, sem marca | 0,055 × 0,085 × 0,022 | ≤ 500 | para a loja (M3) |
| `pacote_tabaco` | pacote de tabaco de enrolar, sem marca | 0,10 × 0,12 × 0,03 | ≤ 500 | para a loja (M3) |
| `seda` | livrinho de seda para enrolar, sem marca | 0,07 × 0,04 × 0,01 | ≤ 300 | para a loja (M3) |
| `isqueiro` | isqueiro de plástico | 0,025 × 0,08 × 0,012 | ≤ 300 | |
| `cinzeiro` | cinzeiro de vidro com bitucas | Ø 0,12 × 0,04 | ≤ 500 | vai nas mesas do bar |

## Personagem (M6)

O boneco é montado por partes, e cada parte é um corpo do ragdoll. O personagem usa o **mesmo esqueleto** do `client/src/entities/pose.ts`.

| Parte | Forma de referência | Pivô (junta) |
|---|---|---|
| `tronco` | cápsula r 0,25, altura 0,66 | quadril (0; 0,50; 0) |
| `cabeca` | esfera r 0,34 (grande, estilo chibi) | pescoço (0; 1,08; 0) |
| `bracoE` / `bracoD` | cápsula r 0,075, altura 0,41, mão na ponta | ombro (±0,30; 0,98; 0) |
| `pernaE` / `pernaD` | cápsula r 0,095, altura 0,50, tênis no pé | quadril (±0,12; 0,50; 0) |

Os acessórios trocáveis (cabelos, chapéus, óculos, roupas) entram como malhas separadas presas nas partes. A lista completa sai no M6.

## Ainda não usados (marcos seguintes)

Uniformes (garçom, GCM, vendedor), carrinho de vendedor ambulante, moto de entrega, interior das casas, móveis de decoração, dominó e dardos.
