# Balcão Pub · Cardápio digital

Cardápio digital do Balcão Pub (Ibitinga/SP): lista completa de lanches, porções e bebidas, busca, montagem do lanche com adicionais, sacola e fechamento do pedido para entrega ou retirada no balcão.

Feito com HTML, Tailwind CSS e JavaScript puro, pensado primeiro para o celular e acessível (teclado, leitor de tela e contraste conferidos por testes automatizados).

> **Protótipo.** Horários, tempos de entrega, taxa, pedido mínimo e contatos são exemplos e ainda serão confirmados. Os pedidos feitos aqui são simulados e não chegam ao pub.

## Rodar localmente

Requer Node.js 20 ou mais novo.

```bash
npm ci
npm run build      # gera dist/index.html (um único arquivo, com CSS, fontes e dados embutidos)
```

Depois é só abrir `dist/index.html` no navegador.

## Testes

```bash
npm test           # testes de unidade + build + testes ponta a ponta
```

Os testes ponta a ponta usam o Playwright com o Chromium já instalado na máquina (`require('playwright')`).

## Publicar no Vercel

As configurações já estão em `vercel.json`, então basta importar o repositório. Se o Vercel pedir:

| Campo | Valor |
|---|---|
| Framework Preset | Other |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Não há variáveis de ambiente.

## Estrutura

| Caminho | O que tem |
|---|---|
| `src/data.js` | Cardápio: produtos, preços (em centavos), adicionais e dados da loja |
| `src/core.js` | Regras puras: preços, escolhas, sacola, horário e validação do pedido |
| `src/app.js` | Interface: monta a tela e liga os eventos |
| `src/template.html`, `src/partials/` | Estrutura da página |
| `src/input.css`, `themes/brasa-remaster.css` | Estilo (Tailwind + tema) |
| `scripts/build.mjs` | Junta tudo em `dist/index.html` |
| `tests/` | Testes de unidade e ponta a ponta |
