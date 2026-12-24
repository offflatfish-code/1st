export type ImportedImage = {
  width: number
  height: number
  original: Blob
  preview: Blob
}

export const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp']
export const maxMB = 20

export function validateFile(file: Pick<Blob, 'size' | 'type'>) {
  if (!acceptedTypes.includes(file.type)) throw new Error('请选择 JPG、PNG 或 WebP 图片。')
  if (!file.size) throw new Error('图片为空，请重新选择。')
  if (file.size > maxMB * 1024 ** 2) throw new Error('每张图片请控制在 ' + maxMB + ' MB 内。')
}

export function imageSize(width: number, height: number) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('图片尺寸无效。')
  if (width * height > 32_000_000 || Math.max(width, height) > 16384) {
    throw new Error('图片分辨率过高，请缩小至 3200 万像素以内，长边不超过 16384 像素。')
  }
  const scale = Math.min(1, 768 / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Check the raster signature before handing a user-selected file to the decoder.
async function checkSignature(file: Blob) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const starts = (...magic: number[]) => magic.every((value, i) => bytes[i] === value)
  if (file.type === 'image/jpeg' && starts(0xff, 0xd8, 0xff)) return
  if (file.type === 'image/png' && starts(137, 80, 78, 71, 13, 10, 26, 10)) return
  if (file.type === 'image/webp' && starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP') return
  throw new Error('无法识别这张图片，请检查文件格式。')
}

export async function importImage(file: File): Promise<ImportedImage> {
  validateFile(file)
  await checkSignature(file)
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => { throw new Error('图片无法打开，请换一张试试。') })
    const { naturalWidth: width, naturalHeight: height } = img
    const canvas = document.createElement('canvas')
    Object.assign(canvas, imageSize(width, height))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法生成预览，请关闭其他页面后重试。')
    ctx.imageSmoothingQuality = 'high'
    // Flatten only the wall print onto neutral paper. The original retains its alpha.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const preview = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('图片预览生成失败。')), 'image/png'))
    // Only the wall uses the thumbnail. The reader gets the original bytes.
    return { width, height, preview, original: file.slice(0, file.size, file.type) }
  } finally {
    URL.revokeObjectURL(url)
  }
}
