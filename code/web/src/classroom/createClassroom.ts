import { POSE_CLASS, ROOM_POSES, SPIKE_STEPS, type RoomPose } from './poses'

export type ClassroomScene = {
  pose: RoomPose
  fail: boolean
  stepIndex: number
  steps: Array<{ id: string; seq: number; body: string }>
  setPose: (pose: RoomPose) => void
  setFail: (fail: boolean) => void
  setStepIndex: (index: number) => void
  teacherClass: () => string
  boardBody: () => string
  currentStepId: () => string
}

/** 自建教室场景：pose + 真板层。禁止半身 video / overlay 公式作为完成态。 */
export function createClassroom(initial: Partial<{ pose: RoomPose; fail: boolean; stepIndex: number }> = {}): ClassroomScene {
  const steps = SPIKE_STEPS.map(step => ({ ...step }))
  const scene: ClassroomScene = {
    pose: initial.pose && ROOM_POSES.includes(initial.pose) ? initial.pose : 'point_step',
    fail: Boolean(initial.fail),
    stepIndex: Math.min(Math.max(initial.stepIndex ?? 1, 0), steps.length - 1),
    steps,
    setPose(this: ClassroomScene, pose) {
      this.pose = pose
    },
    setFail(this: ClassroomScene, fail) {
      this.fail = fail
    },
    setStepIndex(this: ClassroomScene, index) {
      this.stepIndex = Math.min(Math.max(index, 0), steps.length - 1)
    },
    teacherClass(this: ClassroomScene) {
      return ['teacher', POSE_CLASS[this.pose]].filter(Boolean).join(' ')
    },
    boardBody(this: ClassroomScene) {
      return this.steps[this.stepIndex]?.body || ''
    },
    currentStepId(this: ClassroomScene) {
      return this.steps[this.stepIndex]?.id || ''
    },
  }
  return scene
}
