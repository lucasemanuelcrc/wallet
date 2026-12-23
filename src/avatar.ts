import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const path = (userId: string) => `${userId}/avatar`

/** A centred square, small enough to upload quickly; it also drops what the camera wrote in the file. */
async function square(file: File) {
  const image = await createImageBitmap(file).catch(() => { throw new Error('BAD_IMAGE') })
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256)
  return new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('BAD_IMAGE'))), 'image/jpeg', 0.85))
}

/** `photo` in the profile says there is one, and changes when it does. */
async function mark(photo: number | null) {
  const { error } = await supabase.auth.updateUser({ data: { photo } })
  if (error) throw new Error(error.message)
}

export async function savePhoto(userId: string, file: File) {
  const { error } = await supabase.storage.from('avatars').upload(path(userId), await square(file), { upsert: true, contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  await mark(Date.now())
}

export async function removePhoto(userId: string) {
  const { error } = await supabase.storage.from('avatars').remove([path(userId)])
  if (error) throw new Error(error.message)
  await mark(null)
}

/** An address for the photo while the screen is open; empty without one. */
export function usePhoto(userId: string, version: unknown) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let made = ''
    let gone = false
    if (version) {
      // the query keeps the browser from answering with the previous photo
      void supabase.storage.from('avatars').download(`${path(userId)}?v=${String(version)}`).then(({ data }) => {
        if (data && !gone) setUrl((made = URL.createObjectURL(data)))
      })
    }
    return () => {
      gone = true
      URL.revokeObjectURL(made)
      setUrl('')
    }
  }, [userId, version])
  return url
}
