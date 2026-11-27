<script setup lang="ts">
import { computed, ref } from 'vue'
import { compressAvatarImage } from '../utils/media'

const props = withDefaults(
  defineProps<{
    modelValue: string
    /** 通话抽屉可关掉顶部说明（上方已有 FieldHint） */
    showIntro?: boolean
  }>(),
  { showIntro: true },
)

const isSvgDataUri = computed(() => /data:image\/svg\+xml/i.test(props.modelValue))

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const showRaw = ref(false)
const errorText = ref('')

const isDataUri = computed(() => props.modelValue.trim().startsWith('data:image'))
const isHttpUri = computed(() => /^https?:\/\//i.test(props.modelValue.trim()))

const summary = computed(() => {
  if (!props.modelValue.trim()) return '未设置形象'
  if (isSvgDataUri.value) return '当前为「快速开聊」预设形象（仅预览即可，无需编辑编码）'
  if (isDataUri.value) {
    const kb = Math.round((props.modelValue.length * 3) / 4 / 1024)
    return `已上传照片（JPEG 压缩，约 ${kb} KB）`
  }
  if (isHttpUri.value) return '使用公网图片 https 链接'
  return '已填写自定义图片地址'
})

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  errorText.value = ''
  showRaw.value = false
  try {
    emit('update:modelValue', await compressAvatarImage(file, 512))
  } catch (error: any) {
    errorText.value = error?.message || '图片处理失败'
  }
}

function clear() {
  showRaw.value = false
  emit('update:modelValue', '')
}

function pickUpload() {
  fileInput.value?.click()
}
</script>

<template>
  <div class="avatar-uri-field">
    <p v-if="showIntro" class="field-hint-detail" style="margin:0 0 8px">
      只显示大图预览；底层地址默认隐藏，无需手改英文编码。
    </p>
    <div
      class="avatar-uri-preview"
      :class="{ empty: !modelValue }"
      role="button"
      tabindex="0"
      @click="!modelValue && pickUpload()"
      @keydown.enter="!modelValue && pickUpload()"
    >
      <img v-if="modelValue" :src="modelValue" alt="形象预览" />
      <span v-else>点击上传形象</span>
    </div>
    <p class="avatar-uri-summary">{{ summary }}</p>
    <div class="row" style="gap:8px;margin-bottom:8px">
      <button type="button" class="btn small" @click="pickUpload">上传图片</button>
      <button type="button" class="btn small" :disabled="!modelValue" @click="clear">清除</button>
      <button
        v-if="modelValue"
        type="button"
        class="btn small"
        @click="showRaw = !showRaw"
      >
        {{ showRaw ? '隐藏地址' : '展开技术地址' }}
      </button>
      <input ref="fileInput" type="file" accept="image/*" style="display:none" @change="onFile" />
    </div>
    <input
      v-if="!isDataUri"
      class="input"
      :value="modelValue"
      placeholder="或粘贴 https://… 公网图片地址"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <textarea
      v-else-if="showRaw"
      class="textarea avatar-uri-raw"
      :value="modelValue"
      readonly
      rows="4"
    />
    <div v-if="errorText" class="fault" style="margin-top:8px">{{ errorText }}</div>
  </div>
</template>