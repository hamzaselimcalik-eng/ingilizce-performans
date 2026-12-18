/** Soru görseli ve videosu (yüklenen dosya, YouTube veya Vimeo) */
export function embedUrl(url: string) {
  const yt = url.match(/(?:youtu\.be\/|[?&]v=|shorts\/)([\w-]{11})/);
  if (yt && /youtu/.test(url)) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&autoplay=1&mute=1`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  return vm ? `https://player.vimeo.com/video/${vm[1]}?autoplay=1&muted=1` : null;
}

export function Media({ imageUrl, videoUrl, className = "max-h-56 sm:max-h-72" }: { imageUrl: string | null; videoUrl: string | null; className?: string }) {
  if (videoUrl) {
    const embed = embedUrl(videoUrl);
    return embed
      ? <iframe title="Soru videosu" src={embed} allow="autoplay; encrypted-media; fullscreen" className={`aspect-video w-full max-w-xl rounded-2xl border border-white/10 ${className}`} />
      : <video src={videoUrl} controls autoPlay muted playsInline className={`w-full max-w-xl rounded-2xl bg-black ${className}`} />;
  }
  return imageUrl ? <img src={imageUrl} alt="Soru görseli" className={`rounded-2xl object-contain ${className}`} /> : null;
}
