export function cloudErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim().length > 0) {
      return message
    }
  }

  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** index
  const precision = value >= 10 || index === 0 ? 0 : 1

  return `${value.toFixed(precision)} ${units[index]}`
}

export function formatTimestamp(value: number): string {
  if (!value) {
    return ''
  }

  return new Date(value).toLocaleString()
}

export function parseBackupName(name: string): {
  label: string
  uploadedAt: number | null
} {
  const match = /^(.*?)--(.*?)--(\d{13})\.zip$/i.exec(name)
  if (!match) {
    return { label: name.replace(/\.zip$/i, ''), uploadedAt: null }
  }

  const [, instance, world, timestamp] = match
  return {
    label: `${instance} / ${world}`,
    uploadedAt: Number(timestamp),
  }
}
