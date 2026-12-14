import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Phones: saves the text to a file and opens the share sheet (Files, Drive, mail…). */
export async function exportFile(name: string, text: string, mime: string) {
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  file.create()
  await file.write(text)
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name })
}
