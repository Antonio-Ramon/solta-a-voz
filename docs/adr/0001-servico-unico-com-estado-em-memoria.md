# Serviço único com estado em memória

O projeto copia a arquitetura do potluck, mas não o deploy dele (front na Vercel, back no Cloud Run). Aqui o Express serve o build do Angular e o WebSocket no mesmo serviço, em uma única instância fixa, e as Festas vivem só na memória do processo, sem banco de dados.

Motivos: a Vercel não repassa WebSocket nas reescritas, e estado em memória só funciona se todos os celulares e o Telão de uma Festa caírem na mesma instância.

## Consequences

- Reiniciar ou reimplantar o servidor apaga todas as Festas em andamento.
- Não dá para escalar horizontalmente sem antes mover o estado para fora do processo.
- No Cloud Run o serviço roda com mínimo de 0 e máximo de 1 instância. A instância só fica viva enquanto há conexão aberta; sem ninguém conectado, a Festa pode sumir antes das 2 horas previstas.
