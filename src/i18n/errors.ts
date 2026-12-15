import { tr } from './index'
import { TemplateError } from '../templates'
import native from '../../locales/en/native.json'

type NativeCode = keyof typeof native

export class StorageError extends Error {
  readonly code: NativeCode
  constructor(code: NativeCode) {
    super(code)
    this.code = Object.hasOwn(native, code) ? code : 'operationFailed'
  }
}

export function errorText(error: unknown, fallback = tr('native.operationFailed')) {
  if (error instanceof StorageError) return tr(`native.${error.code}`)
  if (error instanceof TemplateError) return tr(`library.${error.code}`)
  return fallback
}
