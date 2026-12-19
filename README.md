This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Loja pública

`/loja` e `/loja/<slug>` atuam como proxy na mesma origem (`www.buzzcafe.com.br/loja`) para
a vitrine hospedada no Sites do PDV (`buzz-pdv`), normalizando `/loja/loja-inicial` e o
domínio raiz `buzzcafe.com.br` com `308` e preservando parâmetros de campanha. As rotas de
suporte `/loja-assets/<caminho>`, `/media/<caminho>` e `/menu/<caminho>` fazem proxy
somente dos recursos públicos permitidos, sem repassar cookies ou credenciais nem a query string.
O tempo limite do PDV é de 30 s e uma falha dele responde `502` com `no-store`: nunca se serve uma
página antiga. Cache dessas rotas:

- bundles com hash (`/loja-assets/assets/…`): `immutable`;
- arquivos sem hash (fotos de `/menu` e `/media`, `/loja-assets/…`): no máximo 5 minutos;
- `304` e erros `5xx` do PDV são repassados como vieram;
- arquivo ausente responde `404` com `no-store` (30 s em `/menu`);
- os redirecionamentos `308` (domínio raiz e `/loja/loja-inicial`) são cacheáveis.

O Worker não tem cache de borda próprio (o cache de borda da v12 foi retirado na #6).

A antiga rota de API pública permanece fechada com `404` e `Cache-Control: no-store`:

- `/api/public/<caminho>`

O redirecionamento legado `/pedir` responde `308` para `/` preservando a query string (UTMs).
Em ambiente de desenvolvimento não produtivo, `PDV_PUBLIC_UPSTREAM_ORIGIN` permite apontar
para uma origem loopback `http://localhost` ou `http://127.0.0.1` quando a requisição
também chega em loopback. No rollout:

1. publique e homologue primeiro o frontend do PDV/Sites e o backend Render;
2. confirme que a vitrine upstream está saudável;
3. publique a landing no Sites a partir da `main`.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Testes

- `pnpm test`: Vitest (unidade e componentes).
- `pnpm test:e2e`: Playwright contra o build de produção (`vinext start`). Confere, em navegador mobile com
  `Save-Data`, que a imagem grande do hero não é baixada no primeiro carregamento. Use
  `E2E_CHROMIUM_EXECUTABLE_PATH` para apontar um Chromium já instalado.
