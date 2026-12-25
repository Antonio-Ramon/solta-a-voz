# Solta a Voz

Karaokê de festa no navegador. Uma tela grande (o **Telão**) toca os vídeos do YouTube, e os celulares de quem está na festa servem para escolher música, entrar na fila e reagir a quem canta.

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

## Requisitos

Node 24.

```bash
npm install
```

## Desenvolvimento

Em dois terminais:

```bash
npm run dev:back
npm run dev:front
```

Para testar com um celular de verdade, rode `npm run dev:front -- --host 0.0.0.0` e abra o Telão pelo endereço da máquina na rede local, para que o QR Code aponte para ele.

## Produção

```bash
npm run build && npm start
```

Um único serviço atende o front, a API e o WebSocket, na porta 3000 por padrão.

| Variável | Para quê |
| --- | --- |
| `PORT` | Porta do servidor (padrão: 3000). |
| `STATIC_DIR` | Pasta do build do front (padrão: `frontend/dist/frontend/browser`). Caminho relativo vale a partir de `backend/`, onde o `npm start` roda. |

**Instância única:** as festas vivem só na memória do processo. Reiniciar ou reimplantar apaga todas as festas em andamento, e não dá para rodar mais de uma instância ([ADR 0001](docs/adr/0001-servico-unico-com-estado-em-memoria.md)).

## Deploy

O destino é o Cloud Run, com um serviço só. É preciso um projeto no Google Cloud com faturamento ativado.

```bash
gcloud run deploy solta-a-voz --source . --region us-central1 \
  --allow-unauthenticated --min-instances 0 --max-instances 1 \
  --cpu 1 --memory 512Mi --concurrency 250 --timeout 3600
```

- A região precisa ser uma das cobertas pela faixa gratuita.
- Cada deploy guarda uma imagem de cerca de 850 MB no Artifact Registry, que tem pouco armazenamento gratuito; apague as imagens antigas de tempos em tempos.
- `--max-instances 1` é obrigatório, porque o estado fica em memória.
- O Cloud Run corta o WebSocket em até 60 minutos, e o cliente reconecta sozinho.
- A primeira visita depois de um período parado espera a instância subir.
- Com mínimo 0, a Festa some poucos minutos depois que todos desconectam.

## Testes

```bash
npm test
npm run typecheck
```

## Documentação

- [`docs/briefing.md`](docs/briefing.md): a especificação do produto.
- [`GLOSSARY.md`](GLOSSARY.md): o vocabulário do projeto.

## Inspiração

A ideia e o clima visual vêm do [ohglooriaoke](https://ohglooriaoke.app.br/). Este é um projeto independente, com nome, identidade e código próprios.
