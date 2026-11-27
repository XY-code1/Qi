<script setup lang="ts">
import type { EduQuestion } from '../../api/edu'

defineProps<{
  question: EduQuestion
  hint: string | null
  explain: string | null
  correct: boolean | null
  submitting: boolean
}>()

const picked = defineModel<string>('picked', { default: '' })
const emit = defineEmits<{ (e: 'submit'): void }>()
</script>

<template>
  <div class="qbox room-q">
    <div class="diag-meta">题库 · questionId {{ question.id }} · 非板上现编</div>
    <p data-testid="DR-STEM">{{ question.stem }}</p>
    <div class="choices" data-testid="DR-ANS">
      <label
        v-for="choice in question.choices"
        :key="choice"
        :style="picked === choice ? 'border-color:var(--cyan)' : undefined"
      >
        <input v-model="picked" type="radio" name="drill" :value="choice" />
        {{ choice }}
      </label>
    </div>
    <button class="btn primary" data-testid="DR-SUBMIT" :disabled="submitting || !picked" @click="emit('submit')">提交</button>
    <p v-if="correct === true" class="hint">答对了。</p>
    <p v-else-if="hint" class="hint" data-testid="DR-HINT">{{ hint }}</p>
    <p v-if="explain" class="hint">{{ explain }}</p>
    <p v-else class="hint">标准答案来自题库，不会用模型现编。</p>
  </div>
</template>
