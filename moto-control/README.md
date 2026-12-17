# Moto Control

Gestão financeira e operacional para mototáxi (temporada em Paulo Afonso/BA, 18/12/2026 – 10/02/2027).
PWA mobile-first, offline, com todos os dados **somente no aparelho** (IndexedDB via Dexie).

## Rodar

```bash
npm install
npm run dev        # desenvolvimento: http://localhost:5173 (e IP da rede local)
npm test           # testes das regras financeiras e do banco
npm run build      # gera dist/ (PWA com service worker)
npm run preview    # serve o build: http://localhost:4173
```

### Usar no iPhone
O service worker exige HTTPS (ou localhost). Publique a pasta `dist/` em qualquer hospedagem estática
gratuita (Vercel, Netlify, GitHub Pages, Cloudflare Pages — `base: './'` já funciona em subpastas),
abra o endereço no **Safari → Compartilhar → Adicionar à Tela de Início**. Os dados financeiros nunca
saem do aparelho; a hospedagem só entrega os arquivos do app.

## Regras financeiras (src/domain)

| Conceito | Regra |
|---|---|
| Tarifa | Sugerida pelo horário da corrida: 00:00–05:59 (configurável) = madrugada (R$ 12 / R$ 24), senão R$ 6 / R$ 12. Valor sempre editável. |
| Turno | Um ativo por vez. Turno que cruza a meia-noite continua o mesmo; cada corrida usa a tarifa do seu horário. Dia operacional = dia de início do turno. |
| Quilometragem | Hodômetro do turno é a referência. km das corridas só entram em análise (km com/sem passageiro); sem hodômetro, usa a soma das corridas. Corrida sem turno conta seus km uma vez. |
| Combustível | Estoque do tanque por custo médio ponderado: abastecer **não** é despesa; o custo é o litro consumido (km ÷ km/l) ao custo médio do tanque. |
| Consumo real | Só entre dois abastecimentos **completos** com hodômetro, somando os parciais do intervalo. Sem isso, usa a referência (36 km/l) e avisa. |
| Manutenção | Reserva = km × R$/km, descontada do lucro. Manutenção paga consome a provisão (não é descontada de novo). |
| Lucro operacional | Bruto − combustível consumido − reserva. Despesas adicionais aparecem à parte ("lucro após despesas"). |
| Caixa real | Entradas − abastecimentos − manutenções pagas − outras despesas. |
| Projeções | Média real por dia da semana (folgas = zero); conservador/otimista = pior/melhor janela de 7 dias. Exigem ≥ 3 dias trabalhados. |

Valores monetários são guardados em centavos inteiros.

## Estrutura

```
src/domain     regras puras + testes (tarifas, combustível, turnos, finanças, análises, projeções)
src/db         Dexie (IndexedDB), repositório com validação Zod, backup/restauração
src/features   telas: início, corridas, abastecimentos, turnos, manutenção, relatórios, configurações
src/components UI reutilizável (cards, sheets, formulários, filtro de período)
src/lib        roteador por hash, exportação CSV/JSON/relatório HTML
```
