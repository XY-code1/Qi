import { getMemoryConfig } from './config'
import { completeSummary, SummaryModelUnavailableError } from './llm'
import type { MemoryService } from './service'

export class MemoryWorker {
  private busy = false
  private timer: NodeJS.Timeout | null = null

  constructor(private memory: MemoryService) {}

  start() {
    this.memory.recoverInterruptedJobs()
    this.kick()
    this.timer = setInterval(() => this.kick(), 5_000)
    this.timer.unref()
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  kick() {
    if (this.busy) return
    this.busy = true
    void this.drain().finally(() => {
      this.busy = false
    })
  }

  private async drain() {
    const config = getMemoryConfig()
    while (true) {
      const job = this.memory.claimNextJob()
      if (!job) return
      console.info(`[memory] 摘要触发 kind=${job.kind} session=${job.sessionId} job=${job.id}`)
      let lastError = ''
      const maxAttempts = config.summaryMaxAttempts
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const started = Date.now()
        try {
          const result = await this.memory.runSummaryJob(job)
          const durationMs = Date.now() - started
          this.memory.finishJob(job.id, {
            status: 'done',
            attempts: attempt,
            durationMs,
            promptTokens: result.promptTokens,
            completionTokens: result.completionTokens,
            lastError: null,
          })
          console.info(
            `[memory] 摘要完成 session=${job.sessionId} kind=${job.kind} durationMs=${durationMs} promptTokens=${result.promptTokens} completionTokens=${result.completionTokens}`,
          )
          lastError = ''
          break
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error)
          const unavailable = error instanceof SummaryModelUnavailableError
          console.warn(
            `[memory] 摘要失败 ${attempt}/${maxAttempts} session=${job.sessionId}: ${lastError}`,
          )
          this.memory.finishJob(job.id, {
            status: 'running',
            attempts: attempt,
            durationMs: Date.now() - started,
            lastError,
          })
          if (unavailable || attempt >= maxAttempts) break
          await sleep(config.summaryRetryBaseMs * 2 ** (attempt - 1))
        }
      }
      if (lastError) {
        this.memory.finishJob(job.id, {
          status: 'pending',
          lastError,
        })
        console.warn(`[memory] 摘要挂起 pending session=${job.sessionId}: ${lastError}`)
      }
    }
  }
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
