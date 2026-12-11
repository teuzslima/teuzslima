# Guia: gerar modelos no Tripo3D para o Boteco do Bairro

Este guia é para você gerar os modelos 3D no **Tripo3D** e me mandar. Eu plugo no jogo no lugar dos placeholders.
As medidas e os nomes de arquivo oficiais estão no [ASSETS.md](ASSETS.md). Aqui ficam o **como** e os **prompts prontos**.

---

## 1. Configuração no Tripo3D (sempre igual)

Os nomes das opções mudam de vez em quando no site; procure as equivalentes.

| Opção | Use |
|---|---|
| Modo | **Text to 3D** para objetos simples. **Image to 3D** quando quiser manter o mesmo estilo em várias peças (ver seção 3) |
| Textura | **Ligada**, com PBR se houver |
| Estilo | "Cartoon", "Stylized" ou "Toy", se o site oferecer |
| Polígonos | Use **Smart Low Poly** ou um limite de faces, se houver (alvos na coluna "Tris" do ASSETS.md). Se não houver, mande assim mesmo; eu reduzo |
| Rig / animação | **Desligado** para objetos e para as partes do personagem. Só ligue para a "Opção B" de personagem (seção 4) |
| Exportar | **GLB** |

**Não se preocupe com tamanho e rotação.** Eu ajusto a escala, giro para a frente certa e acerto o pivô no código. Só confira que o objeto saiu **inteiro, sozinho e sem chão ou fundo**.

---

## 2. Sufixo de estilo (cole no fim de TODO prompt)

O Tripo entende melhor em inglês. Cole isto no fim de cada prompt:

```
, stylized 3D game asset, chibi vinyl toy style, soft rounded shapes, clean simple hand-painted textures, saturated warm colors, low poly, single object, centered, no base, no ground, no background, no text, no logos
```

---

## 3. Dica para tudo combinar: comece por uma imagem

1. Gere primeiro **uma imagem de referência** do personagem e do bar (no próprio Tripo, se ele gerar imagem, ou em qualquer IA de imagem). Exemplo:
   `cute chibi vinyl toy character, giant round head, tiny capsule body, short arms and legs, standing in T-pose, front view, Brazilian street bar at night background`
2. Use **Image to 3D** com recortes dessa imagem para cada parte. O estilo fica igual entre as peças.

---

## 4. Personagem (o que mais melhora o jogo)

O boneco do jogo é feito de **6 partes** que viram ragdoll quando ele cai: cabeça, tronco, 2 braços e 2 pernas. Por isso existem dois caminhos.

### Opção A (recomendada): peças separadas

Funciona direto com o ragdoll e permite **misturar** cabeças, cabelos, roupas e tons de pele (customização do M6).

**Regra de ouro da pele:** gere as partes de pele (cabeça, braço) em **cinza claro liso**. Eu pinto o tom de pele pelo código, e assim um único modelo serve para todos os tons.

| Arquivo | Prompt (antes do sufixo de estilo) |
|---|---|
| `personagem_cabeca.glb` | `chibi toy head only, big perfect sphere head, cute simple face with two glossy black oval eyes, tiny smile, soft pink cheeks, bald, plain light grey skin, front view, no neck, no hair` |
| `cabelo_curto.glb` | `short messy boy hair piece only, hair cap that fits on top of a sphere head, hollow underneath, dark brown` |
| `cabelo_black.glb` | `big round afro puff hair piece only, fits on a sphere head, hollow underneath, black` |
| `cabelo_rabo.glb` | `hair cap with a ponytail at the back, fits on a sphere head, hollow underneath, dark brown` |
| `cabelo_cacheado.glb` | `curly medium length hair piece only, fits on a sphere head, hollow underneath, chestnut brown` |
| `cabelo_trancas.glb` | `hair cap with two long braids, fits on a sphere head, hollow underneath, black` |
| `chapeu_bone.glb` | `baseball cap only, curved brim, plain yellow, fits a big sphere head` |
| `chapeu_palha.glb` | `straw hat only, wide brim, red ribbon band, Brazilian northeast style` |
| `oculos.glb` | `round black glasses frame only, thick cartoon frame, fits a big round face` |
| `personagem_tronco.glb` | `short rounded capsule torso only, wearing a plain t-shirt, no head, no arms, no legs, plain white shirt` |
| `personagem_braco.glb` | `short chubby cartoon arm with round mitten hand, short t-shirt sleeve at the top, arm pointing straight down, plain light grey skin, white sleeve` |
| `personagem_perna.glb` | `short chubby cartoon leg with sneaker, pants, leg pointing straight down, blue jeans, white sneaker` |

Roupas com cor fixa (opcionais, para variar):

| Arquivo | Prompt |
|---|---|
| `tronco_camisa_time.glb` | `capsule torso wearing a yellow and green fictional football jersey with number 10, no head, no arms, no legs` |
| `tronco_camisa_florida.glb` | `capsule torso wearing a colorful floral beach shirt, no head, no arms, no legs` |
| `tronco_regata.glb` | `capsule torso wearing a white tank top, no head, no arms, no legs` |

Só preciso de **um** braço e **uma** perna; eu espelho para o outro lado.

### Opção B: personagem inteiro com rig

Mais rápida para NPCs (o Sêo Zé, o vendedor de espetinho, a Dona Ciça). No Tripo, gere o personagem inteiro **em T-pose** e ligue o **Auto Rig**. Eu ligo os ossos ao ragdoll. Exemplo:

`Sêo Zé, chubby old Brazilian bar owner, chibi vinyl toy style, giant round head, grey mustache, bald with a little white hair on the sides, white tank top, apron, flip-flops, standing in T-pose, front view`

---

## 5. Objetos do bar e da rua

| Arquivo | Prompt |
|---|---|
| `garrafa.glb` | `600ml amber beer bottle, generic label without text, chunky cartoon proportions` |
| `cone.glb` | `orange traffic cone with white reflective stripe and square base` |
| `cadeira_plastico.glb` | `yellow plastic stackable bar chair, Brazilian street bar style` |
| `mesa_plastico.glb` | `square yellow plastic bar table, Brazilian street bar style, red square in the middle of the top` |
| `caixa_cerveja.glb` | `red plastic beer crate full of bottles, bottle caps visible on top` |
| `lixeira.glb` | `green public street trash bin with lid` |
| `viatura.glb` | `fictional city guard patrol car, white with dark blue stripe, red and blue light bar on the roof, compact hatchback, no real insignia, no coat of arms` |
| `bar_balcao.glb` | `long wooden bar counter, dark wood base, light wood top, glowing yellow strip along the front, 9 meters long, low and wide` |
| `banquinho.glb` | `tall bar stool, round red cushioned seat, chrome pole and round base` |
| `sinuca_mesa.glb` | `pool table with green felt and brown wooden frame, six pockets, empty, no balls` |
| `tv_bar.glb` | `old wall-mounted flat TV, thick black plastic frame, blank black screen` |
| `jukebox.glb` | `retro jukebox, glowing orange and pink lights, rounded top` |
| `cinzeiro.glb` | `round glass ashtray with a few cigarette butts` |

Na TV e na barraca de espetinho, a tela e a brasa eu coloco por cima pelo código. Pode gerar a TV com a tela preta.

## 6. Praça, rua e prédios

| Arquivo | Prompt |
|---|---|
| `coreto.glb` | `octagonal white bandstand gazebo, eight thin columns, red cone roof with golden tip, low round platform` |
| `banco_praca.glb` | `wooden park bench with black iron legs and backrest` |
| `arvore_cajueiro.glb` | `cashew tree, short twisted trunk, wide dark green round canopy, small red and yellow cashew fruits` |
| `barraca_churrasquinho.glb` | `street barbecue skewer stall, small wooden table, metal grill with glowing coals, skewers, blue and white striped canopy on four poles` |
| `ponto_onibus.glb` | `bus stop shelter, metal frame, glass back panel, bench, flat roof` |
| `casa_01.glb` … | `small colorful one-story Brazilian house, flat concrete roof with low parapet, blue water tank on top, pastel mint green walls, no door, no windows` (troque a cor em cada casa) |

As casas vêm **sem porta e sem janela**, porque essas partes são colocadas pelo jogo na fachada.

## 7. Itens de fumo

| Arquivo | Prompt |
|---|---|
| `cigarro.glb` | `single cigarette, white paper and orange filter, slightly thick cartoon proportions` |
| `cigarro_enrolado.glb` | `single hand-rolled cigarette, off-white rolling paper, slightly crooked, twisted tip` |
| `maco_cigarro.glb` | `generic cigarette pack, red and white, no brand, no text, lid open with cigarettes showing` |
| `pacote_tabaco.glb` | `small pouch of rolling tobacco, brown kraft paper bag folded on top, no brand, no text` |
| `seda.glb` | `small booklet of rolling papers, thin cardboard cover, one paper sticking out, no brand, no text` |
| `isqueiro.glb` | `plastic disposable lighter, bright translucent color, metal top` |

---

## 8. Como me mandar

**Jeito 1: aqui na conversa.** Anexe os `.glb` e use a mensagem modelo abaixo.

**Jeito 2: pelo Git** (melhor para muitos arquivos). Copie os `.glb` para `boteco-do-bairro\client\public\assets\models\` e rode, na pasta `teuzslima`:

```bash
git add boteco-do-bairro/client/public/assets/models
```

```bash
git commit -m "Modelos do Tripo3D"
```

```bash
git push
```

### Mensagem modelo

Copie, preencha e mande junto:

```
Novos modelos do Tripo3D para o Boteco do Bairro:

- arquivos: personagem_cabeca.glb, cabelo_curto.glb, cone.glb (...)
- enviei por: [anexo aqui / git push]
- personagem: [Opção A peças / Opção B rig]
- o que eu gostei / não gostei:
- algo que quero diferente no jogo:

Por favor: plugue os modelos, ajuste escala/pivô/rotação, reduza polígonos se precisar,
atualize o manifest.json e o ASSETS.md, rode os testes e me mande prints.
```

### Ordem sugerida (maior impacto primeiro)

1. Personagem (Opção A): cabeça, tronco, braço, perna e 2 cabelos
2. `cadeira_plastico`, `mesa_plastico`, `garrafa`, `cone`
3. `bar_balcao`, `banquinho`, `sinuca_mesa`, `jukebox`
4. Itens de fumo
5. Praça e casas
