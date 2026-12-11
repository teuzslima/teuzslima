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
