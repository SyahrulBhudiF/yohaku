/* tslint:disable */
/* eslint-disable */

export interface MediaResolverResponse {
  readonly status: number
  readonly ok: boolean
  readonly headers?: { readonly get?: (name: string) => string | null } | null
  readonly text: () => Promise<string>
}

export type MediaResolverFetch = (
  url: string,
  init: RequestInit,
) => MediaResolverResponse | Promise<MediaResolverResponse>

export interface SocialMediaVideoStream {
  readonly width?: number | null
  readonly height?: number | null
  readonly fps?: number | null
  readonly codec: string
}

export interface SocialMediaAudioStream {
  readonly codec: string
  readonly bitrate?: number | null
  readonly sample_rate?: number | null
  readonly channels?: number | null
}

export interface SocialMediaFormat {
  readonly url: string
  readonly mime_type?: string | null
  readonly container?: string | null
  readonly filesize?: number | null
  readonly bitrate?: number | null
  readonly http_headers?: Array<[string, string]>
  readonly video?: SocialMediaVideoStream | null
  readonly audio?: SocialMediaAudioStream | null
}

export interface SocialMediaDuration {
  readonly secs: number
  readonly nanos: number
}

export interface SocialMediaInfo {
  readonly id: string
  readonly title: string
  readonly description?: string | null
  readonly duration?: SocialMediaDuration | null
  readonly uploader?: string | null
  readonly webpage_url: string
  readonly is_live: boolean
  readonly formats: Array<SocialMediaFormat>
}

/**
 * Resolves public Instagram and Facebook video links into metadata.
 */
export class MediaResolver {
  constructor(fetch: MediaResolverFetch)
  free(): void
  [Symbol.dispose](): void
  resolve(url: string): Promise<SocialMediaInfo>
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module

export function initSync(
  module: { module: BufferSource | WebAssembly.Module } | BufferSource | WebAssembly.Module,
): WebAssembly.Exports

export default function __wbg_init(
  module_or_path?:
    | { module_or_path: InitInput | Promise<InitInput> }
    | InitInput
    | Promise<InitInput>,
): Promise<WebAssembly.Exports>
