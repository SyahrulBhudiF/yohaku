import { runEffect } from "@/infrastructure/runtime"

import { downloadSocialMedia } from "./download"
import { resolveSocialMedia } from "./resolver"
import type { DownloadProgress, SocialMediaDownloadRequest } from "./types"

export { downloadSocialMedia, resolveSocialMedia }
export type {
  BrowserFileHandle,
  BrowserFileWriter,
  DownloadProgress,
  ResolvedSocialMedia,
  SocialMediaDownloadRequest,
  SocialMediaDownloadResult,
} from "./types"

export const resolveSocialMediaEffect = (url: string) => runEffect(resolveSocialMedia(url))

export const downloadSocialMediaEffect = (
  request: SocialMediaDownloadRequest,
  onProgress: (progress: DownloadProgress) => void,
) => runEffect(downloadSocialMedia(request, onProgress))
