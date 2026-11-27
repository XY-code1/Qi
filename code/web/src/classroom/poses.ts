export const ROOM_POSES = ['face_student', 'turn_board', 'point_step', 'lookback'] as const
export type RoomPose = (typeof ROOM_POSES)[number]

export const POSE_CLASS: Record<RoomPose, string> = {
  face_student: '',
  turn_board: 'turn',
  point_step: 'point',
  lookback: 'look',
}

export const SPIKE_STEPS = [
  { id: 'spike-s1', seq: 1, body: '同号两数相加，取相同符号' },
  { id: 'spike-s2', seq: 2, body: '并把绝对值相加　(+3)+(+5)=+(3+5)' },
  { id: 'spike-s3', seq: 3, body: '异号则用较大绝对值减去较小绝对值' },
] as const
