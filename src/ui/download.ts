/** Saves `data` as a file through the browser's download. */
export function downloadFile(file: string, data: BlobPart, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = file
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadText(file: string, text: string, type = 'text/plain') {
  downloadFile(file, text, type)
}
