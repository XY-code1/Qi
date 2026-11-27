/** Wave2：摸底交卷后取今日 pathItem，再开课。 */
export async function completePlacement(call, cookie, subject = '数学', grade = '7') {
  let started = await call('/api/edu/diagnostics', {
    method: 'POST',
    cookie,
    body: { subject, grade },
  })
  if (started.status === 409 && started.json?.error?.code === 'DIAG_IN_PROGRESS') {
    const id = started.json.error.attemptId
    const got = await call(`/api/edu/diagnostics/${id}`, { cookie })
    started = { status: 200, json: { ...got.json, attemptId: id, items: got.json.items }, cookie }
  }
  if (started.status === 409 && started.json?.error?.code === 'DIAG_ALREADY_DONE') {
    const today = await call('/api/edu/path/today', { cookie })
    const item = (today.json?.items || []).find(row => row.subject === subject) || today.json?.items?.[0]
    return { attemptId: null, pathItemId: item?.pathItemId, items: today.json?.items || [], today, submitted: null }
  }
  if (started.status !== 200) return { error: started, pathItemId: null, items: [] }
  const attemptId = started.json.attemptId
  const paper = started.json.items || []
  for (const item of paper) {
    await call(`/api/edu/diagnostics/${attemptId}/answer`, {
      method: 'POST',
      cookie,
      body: { seq: item.seq, studentAnswer: item.choices?.[0] || 'x' },
    })
  }
  const submitted = await call(`/api/edu/diagnostics/${attemptId}/submit`, {
    method: 'POST',
    cookie,
    body: {},
  })
  const today = await call('/api/edu/path/today', { cookie })
  const item = (today.json?.items || []).find(row => row.subject === subject) || today.json?.items?.[0]
  return {
    attemptId,
    pathItemId: item?.pathItemId,
    items: today.json?.items || [],
    started,
    submitted,
    today,
    get: started,
  }
}

export function openLessonBody(pathItemId, extra = {}) {
  return { pathItemId, ...extra }
}
