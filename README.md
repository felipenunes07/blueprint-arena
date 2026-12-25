# Blueprint Arena

Practice system design interviews by drawing an architecture, sending traffic through it and watching what breaks.

![A news feed design under a traffic surge: the app server is overloaded and errors reach 38%](docs/images/failure.png)

## What it does

- **Draw** on a canvas with 45 components, from load balancers and queues to geo indexes.
- **Simulate** live traffic. Each part shows its load, and the panel tracks latency, errors and cache hits against the problem's targets.
- **Break it** with 29 failures, such as a lost availability zone, a cache stampede or a traffic surge.
- **Check** the drawing against the problem's requirements and get a score with hints.
- **Convert** between the drawing and Mermaid flowcharts, in both directions.
- **Learn** from 80 problems, each with a sample solution, and 27 short articles.

![The landing page](docs/images/home.png)

| Chaos | Mermaid |
|---|---|
| ![Choosing failures to switch on](docs/images/chaos.png) | ![A design next to its Mermaid code](docs/images/mermaid.png) |

## Run it

Needs [Node.js](https://nodejs.org) 24.

```sh
npm install
npm run dev
```

Open http://localhost:5180 and create an account. Any email works, because nothing is sent. Data stays in `data/app.db` on your machine.

`npm test` runs the tests.

### Demo without accounts

`npm run build:demo` builds a static version into `dist-demo`. It has no server or sign-in, and designs stay in the visitor's browser. `/try` opens a finished drawing right away. [`vercel.json`](vercel.json) is set up to publish this version on Vercel.

## How it works

**Stack:** React 19, TypeScript, Vite and React Flow. The server uses only Node's built-in modules, including its SQLite.

- **The simulation is a pure function.** [`simulate()`](src/shared/simulate.ts) takes the drawing, the settings and the previous second, and returns the next one. It has no timers or UI in it, so tests can run it directly.
- **Every sample solution is tested.** The tests check that all 80 score 100 and handle their problem's load, so a change to the simulation can't quietly make a problem unsolvable.
- **The server sets the score.** Browser and server share the same rules in [`src/shared`](src/shared), but with accounts, the saved score is always worked out on the server.
- **The Mermaid reader is hand-written.** [`mermaid.ts`](src/shared/mermaid.ts) reads the flowchart syntax the canvas needs and maps names like "Redis" or "Postgres" to components.
- **The demo swaps one file.** [`demo.ts`](src/demo.ts) answers the same requests as the server from the browser's storage, so the screens are shared.
- **Accounts are built in.** Passwords are hashed with scrypt, and session tokens are stored only as hashes.

## Limits

- Component capacities are teaching numbers, not benchmarks.
- It's a portfolio project, not a running service. Emails aren't verified, there's no password reset, and Google sign-in and the Team plan are placeholders.

## Credits

Inspired by [System Design Arena](https://systemdesignarena.com), whose layout and idea it follows closely. It isn't affiliated with that site. The code, problems, articles, name and logo here are its own.

Built with the help of Claude Code.

---

[Guia em português](docs/guia.md): configuração, cópia de segurança e publicação.
