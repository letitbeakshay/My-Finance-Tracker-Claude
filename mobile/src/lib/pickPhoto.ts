import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** Choose a photo; it comes back as a small square picture, as text that can be locked with your other records. */
export async function pickSquarePhoto(size = 256): Promise<string | null> {
  // The system's own picker: the app sees only the photo you choose, so no permission is needed.
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 })
  const photo = result.canceled ? null : result.assets[0]
  if (!photo) return null
  // The size is read after the photo is opened, so it already counts a sideways phone photo as upright.
  const opened = await ImageManipulator.manipulate(photo.uri).renderAsync()
  const side = Math.min(opened.width, opened.height)
  const small = await ImageManipulator.manipulate(photo.uri)
    .crop({ originX: Math.floor((opened.width - side) / 2), originY: Math.floor((opened.height - side) / 2), width: side, height: side })
    .resize({ width: size, height: size })
    .renderAsync()
  const saved = await small.saveAsync({ base64: true, compress: 0.82, format: SaveFormat.JPEG })
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null
}
