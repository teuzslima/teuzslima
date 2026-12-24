# Air Fryer de Domingo: página de vendas

- `index.html`: página de vendas (CSS e JavaScript no próprio arquivo)
- `obrigado.html`: confirmação de compra

## Trocar checkout, pixel e vídeo

Abra `index.html` e edite o bloco `CONFIG`, no começo do arquivo:

| Campo | O que colocar |
| --- | --- |
| `checkoutEssencial` | Link do checkout de R$ 19,90, com `https://` |
| `checkoutCompleto` | Link do checkout de R$ 29,90, com `https://` |
| `metaPixelId` | Só os números do pixel |
| `videoUrl` | Link do YouTube ou Vimeo, ou nome de um `.mp4` nesta pasta |
| `fotoPotes` | Nome da foto dos 5 potes nesta pasta (ex.: `potes.jpg`) |
| `whatsappSuporte` | DDI + DDD + número, só dígitos (ex.: `5579999999999`) |

Sem link de checkout válido, o botão rola até os planos. Sem pixel, nada da Meta é carregado.

**Foto ou vídeo do topo:** coloque o arquivo nesta pasta, ao lado do `index.html`, e escreva o nome
em `fotoPotes` ou `videoUrl`. Com um `.mp4` e uma foto, a foto vira a capa do vídeo. A foto é
cortada em 16:10 no celular e em 4:5 no computador: deixe os potes no centro. Use JPG ou WebP com
cerca de 1200 px de largura e até 200 KB.

**Botões gerais** ("Quero resolver meu almoço da semana"): vão para o checkout do Completo.
Para um deles apenas rolar até os planos, apague o `data-plano="completo"` do botão.

## Preencher antes de publicar

Tudo que falta está entre colchetes, com fundo destacado. Procure por `class="preencher"`:

- prévia da semana: prato, custo, foto e data de referência dos preços
- tempo de preparo, na pergunta "Quanto tempo leva o preparo de domingo?"
- e-mail de suporte (em `index.html` e `obrigado.html`) e CNPJ/CPF
- imagem de compartilhamento: comentário `og:image`, no `<head>`

## Publicar

**Netlify:** em https://app.netlify.com/drop, arraste esta pasta.

**Vercel:** importe o repositório como um projeto novo e, em *Root Directory*, escolha
`air-fryer-de-domingo`. Framework: *Other*. Não há comando de build.

Depois, na plataforma de checkout, configure `https://SEU-DOMINIO/obrigado.html` como página de
obrigado. Boleto e Pix pendentes não devem cair nela, porque ela diz que a compra foi confirmada.

## Eventos do pixel

| Evento | Quando |
| --- | --- |
| `PageView` | Ao abrir a página |
| `ViewContent` | Ao chegar nos planos, uma vez por visita |
| `InitiateCheckout` | Ao clicar em um botão de compra, com plano e valor |

O evento de compra (`Purchase`) não é disparado aqui: ative o pixel na plataforma de checkout.
Os parâmetros `utm_*` da URL são repassados aos links de checkout.
