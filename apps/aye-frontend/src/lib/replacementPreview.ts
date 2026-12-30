/** 按完整行拆分一处替换，首尾相同行只展示一次。保留原始换行符。 */
export function replacementPreview(before: string, after: string) {
  const original = before.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const next = after.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const common = Math.min(original.length, next.length)
  let start = 0
  let end = 0
  while (start < common && original[start] === next[start]) start++
  while (end < common - start && original.at(-end - 1) === next.at(-end - 1)) end++
  return {
    head: original.slice(0, start),
    removed: original.slice(start, original.length - end),
    added: next.slice(start, next.length - end),
    tail: original.slice(original.length - end),
  }
}
