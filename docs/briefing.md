# Briefing: Solta a Voz

Especificação do produto e registro das decisões tomadas na fase de desenho. Os termos em maiúscula estão definidos no [`GLOSSARY.md`](../GLOSSARY.md).

## 1. Visão

Karaokê para grupos, no navegador, sem instalar nada e sem criar conta. Qualquer música do YouTube pode ser cantada: a busca é a tela principal, não existe catálogo fixo.

## 2. Telas

| Rota | Quem usa | O que faz |
| --- | --- | --- |
| `/` | Qualquer pessoa | Botão "Abrir a festa no Telão" e campo para digitar o Código da festa. |
| `/tv/{código}` | Telão | Player do YouTube, QR Code, Fila, Ranking, Reações animadas, resultado e Pódio. |
| `/festa/{código}` | Celular | Entrar na Festa, buscar música, fazer Pedido, reagir e, para o Anfitrião, moderar. |

## 3. Festa e pessoas

- **Criação.** O Telão cria a Festa ao clicar em "Abrir a festa no Telão". Esse clique também libera som automático e tela cheia no navegador.
- **Código da festa.** 4 caracteres, letras maiúsculas e números, sem os que se confundem (`0`, `O`, `1`, `I`). Sobram 32 caracteres, mais de um milhão de códigos.
- **Anfitrião.** O primeiro a escanear o QR Code informa o nome da Festa e o próprio nome, e vira o Anfitrião.
- **Convidados.** Quem escaneia depois informa só o nome. Não existe conta nem senha.
- **Nomes.** De 1 a 20 caracteres. Dois Convidados não podem ter o mesmo nome na mesma Festa; o segundo é avisado e escolhe outro.
- **Telão.** É só tela e player. Não é uma pessoa e não reage. Existe um Telão por Festa: abrir um segundo desliga o primeiro. Fechar ou recarregar o Telão e abrir `/tv/{código}` de novo retoma a Festa, e a música em andamento recomeça do início.

## 4. Fila e Pedidos

- Cada Convidado busca a música pelo celular e faz um Pedido.
- A Fila segue a ordem de chegada.
- Cada Convidado tem no máximo um Pedido por vez. Escolher outra música troca a música do Pedido e mantém o lugar na Fila.
- Enquanto canta, o Convidado já pode fazer um novo Pedido, que entra no fim da Fila.
- O Convidado pode remover o próprio Pedido.

## 5. Busca de músicas

- A busca usa o YouTube pelo servidor, com uma biblioteca que não exige chave de API (por exemplo, `youtubei.js`). A palavra "karaoke" é adicionada à busca automaticamente.
- A busca fica atrás de uma função única, para trocar pela API oficial do YouTube se a biblioteca quebrar.
- O Convidado também pode colar um link do YouTube.
- **Vídeos bloqueados.** O dono do vídeo pode proibir a reprodução fora do YouTube, e isso não tem contorno. O servidor verifica se o vídeo aceita incorporação ao criar o Pedido e recusa com um aviso. Na busca, os resultados bloqueados aparecem desabilitados quando der para saber.

## 6. Apresentação

- O vídeo toca só no Telão. Os celulares não tocam nada.
- Antes do vídeo, o Telão mostra uma contagem "prepare-se".
- Quando o vídeo termina, o Telão mostra o resultado por 10 segundos e chama o próximo da Fila sozinho.
- Se o player der erro, o Telão avisa, pula para o próximo, e a Apresentação não recebe Nota.
- Se chegar a vez de um Convidado desconectado, a Apresentação começa mesmo assim, porque ele pode estar só com o celular bloqueado. Se ele foi embora, o Anfitrião pula.
- Com a Fila vazia, o Telão mostra o QR Code grande, o Código da festa e o Ranking.
- Durante a Apresentação, o vídeo ocupa a tela, e o QR Code fica pequeno em um canto, junto com o nome do Cantor e os próximos da Fila.

## 7. Reações, Nota e Ranking

- **Positivas (+1):** 👏 🔥 ❤️ 🎉 🤩 🙌
- **Negativas (−1):** 👎 😴 🍅
- Cada Convidado tem 5 Reações por Apresentação, positivas ou negativas. O contador zera na próxima música, e o celular mostra quantas restam.
- O Cantor não reage à própria Apresentação.
- No Telão, as positivas sobem do rodapé e as negativas caem do topo, cada uma com o nome de quem reagiu.
- A **Nota** é a soma dos valores das Reações. Pode ser negativa. Só é revelada quando a música termina.
- O **Ranking** classifica os Convidados pela melhor Nota de cada um.
- O **Pódio** mostra os três primeiros do Ranking quando a Festa é encerrada.

## 8. Poderes do Anfitrião

- Pular a Apresentação atual.
- Remover qualquer Pedido da Fila.
- Encerrar a Festa.

O Anfitrião perde o posto se ficar 10 minutos seguidos desconectado; o Convidado conectado há mais tempo assume. O prazo é longo de propósito: celular com a tela bloqueada derruba a conexão, e o Anfitrião não pode perder o posto por guardar o celular no bolso. Ao reconectar antes disso, o contador zera. Quem perdeu o posto não o recupera ao voltar.

## 9. Arquitetura

- **Estrutura.** npm workspaces com `shared` (tipos), `backend` e `frontend`.
- **Frontend.** Angular 22 com componentes standalone, signals e Less com tokens de tema. Sem biblioteca de componentes: os componentes são próprios.
- **Backend.** Express 5 em TypeScript (ESM estrito), configuração validada com zod, fábrica `createApp(deps)` para facilitar os testes.
- **Tempo real.** WebSocket com a biblioteca `ws`. O servidor envia o estado completo da Festa a cada mudança; as Reações trafegam como eventos soltos. REST só para a busca no YouTube.
- **Estado.** As Festas vivem na memória do servidor, sem banco de dados. Reiniciar o servidor apaga as Festas. Enquanto a instância vive, uma Festa com Convidados e sem ninguém conectado por 2 horas é apagada; mas a própria instância para alguns minutos depois que a última conexão fecha, e isso apaga todas as Festas.
- **Celular.** O localStorage guarda o nome e o Código da festa, para reconectar sozinho após queda de conexão.
- **Deploy.** Um serviço único: o Express serve o build do Angular e o WebSocket, no Cloud Run com mínimo de 0 e máximo de 1 instância. Ver [ADR 0001](adr/0001-servico-unico-com-estado-em-memoria.md).
- **Testes.** vitest no backend e no frontend.

## 10. Visual

- Tema de festa: fundo roxo escuro, neon dourado, rosa e ciano, fontes arredondadas.
- Identidade própria: nome, marca e elementos visuais não copiam outro produto.
- three.js só no Telão, para as Reações e para o confete na tela de resultado. O resto das animações é CSS, para o celular ficar leve.
- As animações respeitam `prefers-reduced-motion`.

## 11. Convenções

- Interface em pt-BR.
- Nomes no código em inglês, seguindo o glossário:

| Glossário | Código |
| --- | --- |
| Festa | `Party` |
| Telão | `Stage` |
| Anfitrião | `Host` |
| Convidado | `Guest` |
| Pedido | `Request` |
| Apresentação | `Performance` |
| Reação | `Reaction` |
| Nota | `Score` |

- Comentários em português.

## 12. Fora da primeira versão

- Catálogo curado de músicas.
- Dueto.
- Nota por microfone.
- Painel administrativo.
- Card de resultado para compartilhar.
- Expulsar Convidado.
- Transferir o posto de Anfitrião manualmente.
- Pausar a música e reordenar a Fila.
- Rodízio justo entre Cantores.
- Anúncios e analytics.

## 13. Em aberto

Nada em aberto.
