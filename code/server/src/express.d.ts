declare namespace Express {
  interface Request {
    userId: string
    eduUser?: {
      id: string
      role: 'parent' | 'student' | 'ops'
      login: string
      grade: string | null
    }
  }
}
