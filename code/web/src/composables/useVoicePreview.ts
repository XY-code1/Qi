import { onBeforeUnmount, ref } from 'vue'

export function useVoicePreview() {
  const playingId = ref<string | null>(null)
  const previewError = ref('')
  let audio: HTMLAudioElement | null = null

  function stop() {
    if (!audio) return
    audio.pause()
    audio.currentTime = 0
    audio.src = ''
    audio = null
    playingId.value = null
  }

  function toggle(voiceId: string, src?: string) {
    previewError.value = ''
    if (!src?.trim()) {
      previewError.value = '该音色暂无试听音频'
      return
    }
    if (playingId.value === voiceId) {
      stop()
      return
    }
    stop()
    audio = new Audio(src)
    playingId.value = voiceId
    audio.addEventListener('ended', () => {
      playingId.value = null
      audio = null
    })
    audio.addEventListener('error', () => {
      previewError.value = '试听加载失败，请检查网络或音频地址'
      playingId.value = null
      audio = null
    })
    void audio.play().catch(() => {
      previewError.value = '浏览器阻止自动播放，请再点一次试听'
      playingId.value = null
      audio = null
    })
  }

  onBeforeUnmount(stop)

  return { playingId, previewError, toggle, stop }
}