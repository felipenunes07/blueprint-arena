# Guia em português

Treino de entrevistas de system design: landing, conta, biblioteca de problemas e canvas.
Visual inspirado em systemdesignarena.com. Código, textos, nome e logo são próprios.

- `npm install` e `npm run dev`: abre em http://localhost:5180
- `npm test`: testes de conta, permissões e pontuação
- `npm run feedback`: mostra os recados que as pessoas mandaram, do mais novo ao mais antigo
- `npm run backup`: guarda uma cópia do banco em `backups`; `npm run restore -- arquivo` volta uma cópia
- `npm run build` e `npm start`: versão de produção (só nesta máquina, a menos que você configure o endereço)

Precisa do Node 24. Os dados ficam em `data/app.db` (SQLite).

A biblioteca tem 80 problemas em `src/shared/library.ts` e 27 artigos em `src/shared/articles.ts`. Acrescente problemas
novos no fim da lista, porque os desenhos salvos apontam para a posição. Cada problema traz uma solução de exemplo, e
`npm test` confere se ela passa em tudo e aguenta a carga.

A simulação fica em `src/shared/simulate.ts`. As capacidades de cada componente (em `src/shared/problems.ts`)
são números didáticos, não medições reais. As falhas da aba Chaos ficam em `src/shared/chaos.ts`.

A aba Mermaid lê e escreve fluxogramas (`src/shared/mermaid.ts`). Os nomes que ela reconhece, como "Redis" ou "Postgres",
estão na lista `NAMES`; o que não estiver lá vira App Server, com aviso na tela.

Onde mudar: nome em `src/ui.tsx` (`BRAND`) e `index.html`, problemas em `src/shared/library.ts`, componentes em `src/shared/problems.ts`, planos em `src/pages/Home.tsx`.

## Cópia de segurança

`npm run backup` guarda contas, desenhos e recados em um arquivo conferido, e pode rodar com o site ligado. Para usar outra pasta:
`npm run backup -- D:/copias`, ou a variável `BACKUP_DIR`. Nada é apagado sozinho: remova as cópias antigas quando quiser.

- As cópias têm os emails das pessoas e as senhas em forma cifrada (hash). Guarde em lugar seguro e **fora** da máquina do site.
- Não copie `data/app.db` à mão com o site ligado: parte dos dados fica em arquivos ao lado dele.
- Para voltar uma cópia, pare o site e rode `npm run restore -- backups/arquivo.db`. O banco atual é guardado antes, e
  todos precisam entrar de novo.

## Demonstração na Vercel (sem login)

A versão de demonstração não tem servidor nem contas: os desenhos ficam no navegador de cada pessoa.

1. Em vercel.com, escolha **Add New > Project** e importe o repositório `blueprint-arena`.
2. Não mude nada: o `vercel.json` já traz as configurações. Clique em **Deploy**.
3. Para mandar a alguém, use o endereço com `/try` no fim, que abre direto um desenho pronto.

Para testar antes: `npm run build:demo` e `npx vite preview --outDir dist-demo`.

## Publicar a versão com contas

O site precisa de uma hospedagem que rode Node 24 o tempo todo, tenha **disco permanente** e cuide do HTTPS na frente dele.
Hospedagem só de páginas ou de funções (sem disco) não serve, porque as contas e os desenhos ficam em um arquivo.

1. Construir: `npm ci` e `npm run build`
2. Iniciar: `npm start`, com estas variáveis:

| Variável | Valor |
|---|---|
| `ORIGIN` | O endereço do site, como `https://exemplo.com`. Liga o cookie seguro e o redirecionamento para HTTPS. |
| `HOST` | `0.0.0.0`, para a hospedagem alcançar o servidor. Sem `ORIGIN`, ele se recusa a abrir para fora. |
| `PORT` | A porta que a hospedagem pedir. |
| `DATA_DIR` | A pasta no disco permanente. |

Para rodar bastam `dist`, `server`, `src/shared` e `package.json`. Use um servidor só: o banco é um arquivo e o limite de
tentativas de login fica na memória. O limite por endereço lê o último valor de `X-Forwarded-For`, então deve haver um
único proxy na frente (com Cloudflare mais a hospedagem, por exemplo, é preciso ajustar `addressOf` em `server/api.ts`).

Ainda falta antes de abrir ao público: verificar o email das contas, recuperar senha,
termos de uso e política de privacidade.
