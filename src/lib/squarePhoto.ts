/** Cuts the middle square out of a picture and makes it small, as text that can be locked with your other records. */
export async function squarePhoto(file: Blob, size = 256): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((done, fail) => {
      const el = new Image()
      el.onload = () => done(el)
      el.onerror = () => fail(new Error('That file could not be opened as a photo.'))
      el.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    if (!side) throw new Error('That file could not be opened as a photo.')
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const c = canvas.getContext('2d')
    if (!c) throw new Error('This browser cannot resize photos.')
    // See-through pictures get a white ground, since a JPEG has none.
    c.fillStyle = '#fff'
    c.fillRect(0, 0, size, size)
    c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}
