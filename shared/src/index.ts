// Contrato compartilhado entre servidor e front: só tipos e constantes literais.
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const POSITIVE_EMOJIS = ['👏', '🔥', '❤️', '🎉', '🤩', '🙌'] as const;
export const NEGATIVE_EMOJIS = ['👎', '😴', '🍅'] as const;
export const REACTIONS_PER_PERFORMANCE = 5;

export type Phase = 'idle' | 'playing' | 'results' | 'ended';

export interface Song { videoId: string; title: string; channel: string }
export interface SearchResult extends Song { durationLabel: string | null }

export interface GuestView {
  id: string; name: string; connected: boolean; isHost: boolean;
  bestScore: number | null; reactionsLeft: number;
}
export interface RequestView { id: string; guestId: string; song: Song }
/** `score` só é diferente de null na fase `results`. */
export interface PerformanceView { id: string; guestId: string; song: Song; score: number | null }
export interface RankingEntry { guestId: string; name: string; bestScore: number }

export interface PartyState {
  code: string; name: string | null; phase: Phase;
  guests: GuestView[]; queue: RequestView[];
  performance: PerformanceView | null; ranking: RankingEntry[];
}

export type ErrorCode =
  | 'bad_message' | 'party_not_found' | 'party_ended'
  | 'name_invalid' | 'name_taken' | 'party_name_required' | 'guest_not_found'
  | 'forbidden' | 'request_not_found' | 'video_unavailable' | 'video_not_embeddable'
  | 'not_playing' | 'own_performance' | 'no_reactions_left' | 'invalid_emoji'
  | 'server_full' | 'party_full';

export type ClientMessage =
  | { type: 'stage:open'; code?: string }
  | { type: 'party:peek'; code: string }
  | { type: 'guest:join'; code: string; name: string; partyName?: string }
  | { type: 'guest:resume'; code: string; token: string }
  | { type: 'request:set'; video: string }          // id do vídeo ou link do YouTube
  | { type: 'request:remove'; requestId: string }
  | { type: 'reaction:send'; emoji: string }
  | { type: 'performance:skip' }
  | { type: 'party:end' }
  | { type: 'song:ended'; performanceId: string }
  | { type: 'song:error'; performanceId: string };

export type ServerMessage =
  | { type: 'stage:ready'; code: string }
  | { type: 'stage:replaced' }
  | { type: 'guest:replaced' }
  | { type: 'party:info'; code: string; name: string | null; hasHost: boolean }
  | { type: 'guest:joined'; guestId: string; token: string }
  | { type: 'state'; state: PartyState }
  | { type: 'reaction'; guestName: string; emoji: string; positive: boolean }
  | { type: 'error'; code: ErrorCode };
