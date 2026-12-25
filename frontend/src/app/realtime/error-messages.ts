import type { ErrorCode } from '@solta-a-voz/shared';

const MESSAGES: Record<ErrorCode, string> = {
  bad_message: 'Algo deu errado. Tente de novo.',
  party_not_found: 'Festa não encontrada. Ela pode ter sido encerrada, ou o código está errado.',
  party_ended: 'Esta festa já foi encerrada.',
  name_invalid: 'O nome precisa ter de 1 a 20 caracteres; o nome da festa, de 1 a 40.',
  name_taken: 'Já tem alguém com esse nome nesta festa. Escolha outro.',
  party_name_required: 'Dê um nome para a festa.',
  guest_not_found: 'Não achamos você nesta festa. Entre de novo.',
  forbidden: 'Você não pode fazer isso.',
  request_not_found: 'Esse Pedido não está mais na Fila.',
  video_unavailable: 'Esse vídeo não está disponível. Escolha outro.',
  video_not_embeddable: 'O dono desse vídeo não deixa tocar fora do YouTube. Escolha outro.',
  not_playing: 'Nenhuma música está tocando agora.',
  own_performance: 'Você não pode reagir à sua própria Apresentação.',
  no_reactions_left: 'Suas Reações para esta música acabaram.',
  invalid_emoji: 'Essa Reação não existe.',
  server_full: 'Há festas demais abertas agora. Tente de novo em alguns minutos.',
  party_full: 'Esta festa já está cheia.',
};

export const errorMessage = (code: ErrorCode): string => MESSAGES[code];
