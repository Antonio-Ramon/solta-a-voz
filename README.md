# Solta a Voz

Karaokê de festa no navegador. Uma tela grande (o **Telão**) toca os vídeos do YouTube, e os celulares de quem está na festa servem para escolher música, entrar na fila e reagir a quem canta.

> **Estado do projeto:** fase de desenho. As decisões estão documentadas; o código ainda não foi escrito.

## Como funciona

1. Alguém abre o site na TV ou no notebook e clica em "Abrir a festa no Telão". O Telão mostra um QR Code e um código de 4 caracteres.
2. A primeira pessoa que escaneia o QR Code dá nome à festa, informa o próprio nome e vira o **Anfitrião**.
3. Os demais escaneiam o mesmo QR Code, informam o nome e entram como **Convidados**.
4. Cada Convidado busca uma música no YouTube pelo celular e faz o seu **Pedido**, que entra na **Fila** por ordem de chegada.
5. O Telão toca a música da vez. Enquanto o Cantor canta, os outros mandam **Reações**, que sobem animadas no Telão.
6. Quando a música termina, o Telão revela a **Nota** e chama o próximo da Fila.
7. Ao encerrar a festa, o Telão mostra o **Pódio**.

## Reações e Nota

| Tipo | Emojis | Valor |
| --- | --- | --- |
| Positivas | 👏 🔥 ❤️ 🎉 🤩 🙌 | +1 cada |
| Negativas | 👎 😴 🍅 | −1 cada |

Cada Convidado tem 5 Reações por Apresentação. A Nota é a soma das Reações e pode ficar negativa.

## Stack

- **Monorepo:** npm workspaces com `shared`, `backend` e `frontend`.
- **Frontend:** Angular 22 (signals, Less), three.js para as animações do Telão.
- **Backend:** Express 5 em TypeScript, zod, WebSocket com `ws`.
- **Sem banco de dados:** as festas vivem na memória do servidor.
- **Testes:** vitest.

## Documentação

- [`docs/briefing.md`](docs/briefing.md): a especificação completa, com todas as decisões de produto e técnicas.
- [`GLOSSARY.md`](GLOSSARY.md): o vocabulário do projeto. O código usa esses termos.
- [`docs/adr/`](docs/adr/): decisões de arquitetura difíceis de reverter.

## Inspiração

A ideia e o clima visual vêm do [ohglooriaoke](https://ohglooriaoke.app.br/). Este é um projeto independente, com nome, identidade e código próprios.
