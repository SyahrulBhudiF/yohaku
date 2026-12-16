import type {
  SocialMediaFormat,
  SocialMediaInfo,
  SocialMediaPlatform,
} from "@/libs/schemas/social-media"

import type { MergeContainer } from "./merge"
import type { MergedVideo } from "./validation"

export interface ResolvedSocialMedia {
  readonly info: SocialMediaInfo
  readonly platform: SocialMediaPlatform
  readonly videoId: string | null
  readonly videoFormat: SocialMediaFormat | null
  readonly audioFormat: SocialMediaFormat | null
  readonly mergedVideo: MergedVideo | null
}

export interface BrowserFileHandle {
  createWritable: () => Promise<BrowserFileWriter>
}

export interface BrowserFileWriter {
  write: (data: Uint8Array) => Promise<void>
  close: () => Promise<void>
  abort?: () => Promise<void>
}

export interface SocialMediaDownloadRequest {
  readonly format: SocialMediaFormat
  readonly platform: SocialMediaPlatform
  readonly fileName: string
  readonly mode: "video" | "mp3"
  readonly videoId?: string
  readonly saveHandle?: BrowserFileHandle
  readonly merge?: {
    readonly video: SocialMediaFormat
    readonly audio: SocialMediaFormat
    readonly container: MergeContainer
  }
}

export interface DownloadProgress {
  readonly phase: "download" | "convert" | "merge"
  readonly progress: number
}

export type SocialMediaDownloadResult =
  | {
      readonly kind: "saved"
      readonly fileName: string
      readonly outputBytes: number
    }
  | {
      readonly kind: "file"
      readonly blob: Blob
      readonly fileName: string
      readonly inputBytes: number
      readonly outputBytes: number
    }
