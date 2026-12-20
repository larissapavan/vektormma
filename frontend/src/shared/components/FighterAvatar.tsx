import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { photoRightsText, usePhotoCredit } from '../hooks/usePhotoCredit'

type FighterAvatarProps = {
  name: string
  imageUrl: string | null
  className?: string
  /** Load the portraits in the home page highlight before thumbnails. */
  priority?: boolean
  /** Gold/red ring for belt holders. */
  highlight?: boolean
}

/** Square headshot thumbnail with an initials fallback on a dark background. */
export function FighterAvatar({ name, imageUrl, className = 'h-14 w-14', priority = false, highlight = false }: FighterAvatarProps) {
  const { i18n } = useTranslation()
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const credit = usePhotoCredit(imageUrl)
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')

  return (
    <span
      title={credit && imageUrl && failedUrl !== imageUrl ? photoRightsText(credit, i18n.language) : undefined}
      className={`relative grid ${className} shrink-0 place-items-center overflow-hidden rounded-sm border-2 bg-[var(--avatar-bg)] ${
        highlight
          ? 'border-[var(--gold)]'
          : 'border-[var(--rule)]'
      }`}
    >
      {showImage ? (
        <img
          src={imageUrl ?? undefined}
          width={96} height={96}
          alt={name}
          loading={priority?'eager':'lazy'}
          fetchPriority={priority?'high':'auto'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(imageUrl)}
          className="absolute inset-0 h-full w-full object-cover object-[50%_12%]"
        />
      ) : (
        <span className="font-display grid size-full place-items-center bg-[#292927] text-sm font-bold tracking-wider text-white" aria-hidden="true">
          {initials}
        </span>
      )}
    </span>
  )
}
