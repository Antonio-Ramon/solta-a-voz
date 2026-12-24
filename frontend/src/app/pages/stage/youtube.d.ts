// Só o pedaço da IFrame API do YouTube que o player usa.
declare namespace YT {
  interface PlayerOptions {
    host: string;
    width: string;
    height: string;
    videoId: string;
    playerVars: Record<string, number>;
    events: {
      onReady(event: { target: Player }): void;
      onAutoplayBlocked(): void;
      onStateChange(event: { data: number }): void;
      onError(): void;
    };
  }
  interface Player {
    destroy(): void;
    playVideo(): void;
  }
}

interface Window {
  YT?: { Player?: new (target: HTMLElement, options: YT.PlayerOptions) => YT.Player };
  onYouTubeIframeAPIReady?: () => void;
}
