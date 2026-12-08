// O TikTok recusa fotos acima de 1080p (fail_reason "picture_size_check_failed"),
// e a câmera do iPhone gera 4032x3024 ou mais. Reduz pra caber em 1920x1080
// (na orientação da foto) e exporta JPEG; fotos que já cabem voltam intactas.
export async function fitTo1080p(file) {
  const bitmap = await createImageBitmap(file) // já aplica a rotação do EXIF
  const long = Math.max(bitmap.width, bitmap.height)
  const short = Math.min(bitmap.width, bitmap.height)
  const scale = Math.min(1, 1920 / long, 1080 / short)
  if (scale === 1) {
    bitmap.close()
    return file
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // PNG transparente não vira fundo preto no JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error(`Não foi possível ajustar a imagem ${file.name}.`)
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}
