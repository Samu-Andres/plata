/** Guarda un archivo. En el iPhone abre Compartir (Guardar en Archivos, mail...). Devuelve false si se canceló. */
export async function saveFile(name: string, type: string, content: string) {
  const file = new File([content], name, { type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false
      // Compartir falló por otra cosa: se intenta la descarga común.
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return true
}
